import type { ExpandedAgentRole, OrchestrationStepSummary } from '../../src/types/chat';
import {
  executeWithModelAdapter,
  type NormalizedAdapterResponse,
  type NormalizedChatInput,
} from '../modelAdapters';
import { recordMeasuredModelOutcome, type RegisteredAiModel } from '../modelRegistry';
import { getAgentDefinition } from './agentRegistry';
import { inspectNodeApprovalRequirement } from './approvalGate';
import { extractPatchesFromModelOutput } from './artifactManager';
import { canConsumeModelCall, consumeModelCall, createBudgetState } from './budgetManager';
import { buildNodeScopedContext } from './contextManager';
import { selectBestModelForTask } from './modelRouter';
import { validateDagAcyclic } from './planner';
import { shouldRetryNodeAttempt } from './retryManager';
import { parseVerificationReview } from './reviewer';
import type {
  ApprovalGateRequest,
  BudgetLimits,
  DagPlan,
  DagTaskNode,
  OrchestrationExecutionReport,
  TaskNodeExecutionState,
} from './types';
import { SharedAgentWorkspace } from './workspaceManager';

export type NodeModelInvoker = (params: {
  node: DagTaskNode;
  target: RegisteredAiModel;
  prompt: string;
  systemInstruction: string;
  timeoutMs: number;
  signal?: AbortSignal;
}) => Promise<NormalizedAdapterResponse>;

export async function defaultAdapterInvoker(params: {
  node: DagTaskNode;
  target: RegisteredAiModel;
  prompt: string;
  systemInstruction: string;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<NormalizedAdapterResponse> {
  const input: NormalizedChatInput = {
    messages: [{ role: 'user', content: params.prompt }],
    systemInstruction: params.systemInstruction,
    timeoutMs: params.timeoutMs,
    signal: params.signal,
    hasFileAttachments: Boolean(params.node.requiredCapabilities.files),
  };
  const res = await executeWithModelAdapter(
    {
      id: params.target.id,
      canonicalId: params.target.canonicalId,
      name: params.target.name,
      model: params.target.model,
      origin: params.target.origin,
      kind: params.target.kind,
      providerId: params.target.providerId,
      adapterId: params.target.adapterId,
      endpoint: params.target.endpoint,
      queryParam: params.target.queryParam,
      systemParam: params.target.systemParam,
      extraParams: params.target.extraParams,
      preferFallbackFirst: params.target.preferFallbackFirst,
      fallbackGetEndpoint: params.target.fallbackGetEndpoint,
      fallbackQueryParam: params.target.fallbackQueryParam,
      supportsVision: params.target.supportsVision,
      supportsFileReading: params.target.supportsFileReading,
      supportsReasoning: params.target.supportsReasoning,
      supportsSessionMemory: params.target.supportsSessionMemory,
      supportsStructuredOutput: params.target.supportsStructuredOutput,
    },
    input
  );
  recordMeasuredModelOutcome(params.target.id, {
    ok: res.ok,
    latencyMs: res.latencyMs,
    degraded: res.ok && res.latencyMs > 5500,
    reason: res.ok ? `Executado em ${res.latencyMs}ms.` : res.error,
  });
  return res;
}

export interface ExecuteDagOptions {
  plan: DagPlan;
  models: RegisteredAiModel[];
  baseSystemInstruction: string;
  requestedModelId: string;
  requestedModelName: string;
  extraProjectContext?: string;
  evalScoresByModel?: Record<string, number>;
  budgetLimits?: Partial<BudgetLimits>;
  approvedNodeIds?: string[];
  signal?: AbortSignal;
  invoker?: NodeModelInvoker;
  onProgress?: (state: TaskNodeExecutionState) => void;
}

export async function executeDagPlan(options: ExecuteDagOptions): Promise<OrchestrationExecutionReport> {
  const { plan, models } = options;
  const { limits, state: budgetState } = createBudgetState(options.budgetLimits);
  const invoker = options.invoker || defaultAdapterInvoker;
  const workspace = new SharedAgentWorkspace();
  const approvedSet = new Set(options.approvedNodeIds || []);

  const acyclicCheck = validateDagAcyclic(plan.nodes);
  if (!acyclicCheck.valid) {
    return {
      ok: false,
      planId: plan.planId,
      strategy: plan.strategy,
      finalOutput: '',
      usedModelId: options.requestedModelId,
      usedModelName: options.requestedModelName,
      requestedModelId: options.requestedModelId,
      requestedModelName: options.requestedModelName,
      providerId: 'none',
      adapterId: 'none',
      fallbackUsed: false,
      steps: [],
      nodeStates: [],
      budgetState,
      error: acyclicCheck.error || 'DAG inválido.',
    };
  }

  if (plan.nodes.length > limits.maxSteps) {
    return {
      ok: false,
      planId: plan.planId,
      strategy: plan.strategy,
      finalOutput: '',
      usedModelId: options.requestedModelId,
      usedModelName: options.requestedModelName,
      requestedModelId: options.requestedModelId,
      requestedModelName: options.requestedModelName,
      providerId: 'none',
      adapterId: 'none',
      fallbackUsed: false,
      steps: [],
      nodeStates: [],
      budgetState,
      error: `Plano excede o limite máximo de etapas (${plan.nodes.length}/${limits.maxSteps}).`,
    };
  }

  const nodeStateMap = new Map<string, TaskNodeExecutionState>();
  for (const node of plan.nodes) {
    nodeStateMap.set(node.id, {
      nodeId: node.id,
      role: node.role,
      title: node.title,
      status: 'pending',
      durationMs: 0,
      attempts: 0,
      fallbackUsed: false,
    });
  }

  let pendingApprovalGate: ApprovalGateRequest | undefined;

  const runSingleNode = async (node: DagTaskNode): Promise<void> => {
    const state = nodeStateMap.get(node.id)!;

    if (options.signal?.aborted) {
      state.status = 'cancelled';
      state.error = 'Execução cancelada pelo usuário.';
      options.onProgress?.({ ...state });
      return;
    }

    // Approval Gate check before executing high-risk/mutating node
    if (!approvedSet.has(node.id)) {
      const gate = inspectNodeApprovalRequirement(node);
      if (gate) {
        state.status = 'awaiting_approval';
        state.error = gate.reason;
        pendingApprovalGate = gate;
        options.onProgress?.({ ...state });
        return;
      }
    }

    state.status = 'running';
    state.startedAt = Date.now();
    options.onProgress?.({ ...state });

    const routing = selectBestModelForTask({
      models,
      role: node.role,
      preferredModelId: node.preferredModelId,
      requiredCapabilities: node.requiredCapabilities,
      fallbackPolicy: node.fallbackPolicy,
      evalScoresByModel: options.evalScoresByModel,
    });

    if (!routing.ok || routing.fallbackChain.length === 0) {
      state.status = 'failed';
      state.finishedAt = Date.now();
      state.durationMs = state.finishedAt - (state.startedAt || state.finishedAt);
      state.error = routing.error || 'Nenhum modelo elegível.';
      state.routingRationale = routing.rationale;
      options.onProgress?.({ ...state });
      return;
    }

    const agentDef = getAgentDefinition(node.role);
    const scopedPrompt = buildNodeScopedContext({
      node,
      completedStates: nodeStateMap,
      extraProjectContext: options.extraProjectContext,
    });
    const combinedSystem = `${options.baseSystemInstruction}\n\n${agentDef.systemPrompt}`.trim();

    let lastErr = '';
    let succeeded = false;

    for (const candidateTarget of routing.fallbackChain) {
      if (options.signal?.aborted) break;

      const maxAttemptsForCandidate =
        node.fallbackPolicy === 'none' ? 1 : limits.maxRetriesPerStep + 1;

      for (let attempt = 1; attempt <= maxAttemptsForCandidate; attempt++) {
        const budgetOk = canConsumeModelCall(budgetState, limits);
        if (!budgetOk.ok) {
          lastErr = budgetOk.reason;
          break;
        }

        state.attempts += 1;
        consumeModelCall(budgetState, attempt > 1);

        const res = await invoker({
          node,
          target: candidateTarget,
          prompt: scopedPrompt,
          systemInstruction: combinedSystem,
          timeoutMs: limits.stepTimeoutMs,
          signal: options.signal,
        });

        if (res.ok && res.text.trim()) {
          const isFallbackFromRequested = Boolean(
            node.preferredModelId && candidateTarget.id !== node.preferredModelId
          );
          state.status = 'completed';
          state.output = res.text;
          state.usedModelId = candidateTarget.id;
          state.usedModelName = candidateTarget.name;
          state.providerId = res.providerId || candidateTarget.providerId;
          state.adapterId = res.adapterId || candidateTarget.adapterId;
          state.fallbackUsed = isFallbackFromRequested || routing.fallbackUsed;
          state.fallbackReason = isFallbackFromRequested
            ? routing.fallbackReason ||
              `Modelo preferido falhou ou indisponível; alternado para ${candidateTarget.name}.`
            : routing.fallbackReason;
          state.routingRationale = routing.rationale;

          if (node.expectedOutputKind === 'review') {
            const verdict = parseVerificationReview(res.text);
            state.reviewApproved = verdict.approved;
            state.reviewNotes = verdict.normalizedNotes;
          }

          const patches = extractPatchesFromModelOutput(res.text, node.role);
          if (patches.length > 0) {
            workspace.applyPatches(patches, `${node.title}: ${patches.length} arquivo(s)`);
          }

          succeeded = true;
          break;
        }

        lastErr = res.error || `${candidateTarget.name} falhou.`;
        const retryDecision = shouldRetryNodeAttempt({
          attempt,
          maxRetries: limits.maxRetriesPerStep,
          errorCode: res.errorCode,
          aborted: options.signal?.aborted,
        });
        if (!retryDecision.retry) break;
        if (retryDecision.delayMs > 0) {
          await new Promise((r) => setTimeout(r, retryDecision.delayMs));
        }
      }

      if (succeeded) break;
      if (node.fallbackPolicy === 'strict' || node.fallbackPolicy === 'none') break;
      if (budgetState.exceededReason) break;
    }

    state.finishedAt = Date.now();
    state.durationMs = state.finishedAt - (state.startedAt || state.finishedAt);
    if (!succeeded) {
      state.status = options.signal?.aborted ? 'cancelled' : 'failed';
      state.error = lastErr || 'Falha na execução da etapa.';
    }
    options.onProgress?.({ ...state });
  };

  // Topological parallel wave execution respecting dependencies & maxConcurrency
  while (true) {
    if (options.signal?.aborted) {
      for (const s of nodeStateMap.values()) {
        if (s.status === 'pending') {
          s.status = 'cancelled';
          s.error = 'Cancelado pelo usuário.';
        }
      }
      break;
    }

    if (pendingApprovalGate) {
      for (const s of nodeStateMap.values()) {
        if (s.status === 'pending') {
          s.status = 'skipped';
          s.error = 'Aguardando aprovação humana da etapa anterior.';
        }
      }
      break;
    }

    // Mark nodes whose dependency failed/cancelled/skipped as skipped
    let markedBlocked = false;
    for (const node of plan.nodes) {
      const state = nodeStateMap.get(node.id)!;
      if (state.status !== 'pending') continue;
      const failedDep = node.dependsOn.find((depId) => {
        const depStatus = nodeStateMap.get(depId)?.status;
        return depStatus === 'failed' || depStatus === 'cancelled' || depStatus === 'skipped' || depStatus === 'awaiting_approval';
      });
      if (failedDep) {
        state.status = 'skipped';
        state.error = `Ignorada porque a dependência "${failedDep}" não concluiu.`;
        markedBlocked = true;
      }
    }

    const readyNodes = plan.nodes.filter((node) => {
      const state = nodeStateMap.get(node.id)!;
      if (state.status !== 'pending') return false;
      return node.dependsOn.every((depId) => nodeStateMap.get(depId)?.status === 'completed');
    });

    if (readyNodes.length === 0) {
      if (!markedBlocked) break;
      continue;
    }

    // Execute ready wave bounded to limits.maxConcurrency
    for (let i = 0; i < readyNodes.length; i += limits.maxConcurrency) {
      if (options.signal?.aborted || pendingApprovalGate) break;
      const batch = readyNodes.slice(i, i + limits.maxConcurrency);
      await Promise.all(batch.map((n) => runSingleNode(n)));
    }
  }

  const allStates = plan.nodes.map((n) => nodeStateMap.get(n.id)!);
  const completedNonReview = [...allStates]
    .reverse()
    .find((s) => s.status === 'completed' && !/VERIFIER|QA_ENGINEER/.test(s.role) && s.output);
  const fallbackPrimary = [...allStates].reverse().find((s) => s.status === 'completed' && s.output);
  const primaryNode = completedNonReview || fallbackPrimary;

  const failedNodes = allStates.filter((s) => s.status === 'failed');
  const cancelled = Boolean(options.signal?.aborted) || allStates.some((s) => s.status === 'cancelled');

  // If ANY non-optional synthesis node failed (no primary output OR critical node failed when plan isn't just advisory review), report honest failure!
  const criticalFailure =
    !primaryNode ||
    failedNodes.some((f) => f.nodeId === 'direct_reply' || f.nodeId === 'synth_node' || f.nodeId === 'web_dev' || f.nodeId === 'game_dev');

  const steps: OrchestrationStepSummary[] = allStates.map((s) => {
    const def = getAgentDefinition(s.role as ExpandedAgentRole);
    return {
      agent: s.role,
      roleLabel: def.label,
      modelName: s.usedModelName || options.requestedModelName,
      usedModelId: s.usedModelId,
      providerId: s.providerId,
      adapterId: s.adapterId,
      fallbackUsed: s.fallbackUsed,
      fallbackReason: s.fallbackReason,
      status: s.status === 'completed' ? 'completed' : s.status === 'failed' ? 'failed' : 'skipped',
      durationMs: s.durationMs,
      summary:
        s.status === 'completed'
          ? s.reviewNotes || `${s.title} concluída (${s.usedModelName || 'LOID'}).`
          : s.error || `${s.title} não concluída (${s.status}).`,
    };
  });

  if (pendingApprovalGate) {
    return {
      ok: false,
      planId: plan.planId,
      strategy: plan.strategy,
      finalOutput: '',
      usedModelId: primaryNode?.usedModelId || options.requestedModelId,
      usedModelName: primaryNode?.usedModelName || options.requestedModelName,
      requestedModelId: options.requestedModelId,
      requestedModelName: options.requestedModelName,
      providerId: primaryNode?.providerId || 'none',
      adapterId: primaryNode?.adapterId || 'none',
      fallbackUsed: Boolean(primaryNode?.fallbackUsed),
      fallbackReason: primaryNode?.fallbackReason,
      steps,
      nodeStates: allStates,
      budgetState,
      pendingApprovalGate,
      workspaceSnapshot: workspace.getSnapshot(),
      error: pendingApprovalGate.reason,
    };
  }

  if (cancelled || criticalFailure) {
    const errorMsg = cancelled
      ? 'Execução cancelada antes da conclusão.'
      : failedNodes[0]?.error || 'Falha na execução do pipeline multiagente.';
    return {
      ok: false,
      planId: plan.planId,
      strategy: plan.strategy,
      finalOutput: '',
      usedModelId: primaryNode?.usedModelId || options.requestedModelId,
      usedModelName: primaryNode?.usedModelName || options.requestedModelName,
      requestedModelId: options.requestedModelId,
      requestedModelName: options.requestedModelName,
      providerId: primaryNode?.providerId || 'none',
      adapterId: primaryNode?.adapterId || 'none',
      fallbackUsed: Boolean(primaryNode?.fallbackUsed),
      fallbackReason: primaryNode?.fallbackReason,
      steps,
      nodeStates: allStates,
      budgetState,
      workspaceSnapshot: workspace.getSnapshot(),
      cancelled,
      error: errorMsg,
    };
  }

  return {
    ok: true,
    planId: plan.planId,
    strategy: plan.strategy,
    finalOutput: primaryNode.output || '',
    usedModelId: primaryNode.usedModelId || options.requestedModelId,
    usedModelName: primaryNode.usedModelName || options.requestedModelName,
    requestedModelId: options.requestedModelId,
    requestedModelName: options.requestedModelName,
    providerId: primaryNode.providerId || 'obitotech-neural',
    adapterId: primaryNode.adapterId || 'unknown',
    fallbackUsed: primaryNode.fallbackUsed || primaryNode.usedModelId !== options.requestedModelId,
    fallbackReason: primaryNode.fallbackReason,
    steps,
    nodeStates: allStates,
    budgetState,
    workspaceSnapshot: workspace.getSnapshot(),
  };
}
