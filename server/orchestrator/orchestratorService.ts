import type { RegisteredAiModel } from '../modelRegistry';
import { createLoidTask, updateLoidTask } from '../taskCenterService';
import { listAgentDefinitions } from './agentRegistry';
import { buildExecutionDagPlan } from './planner';
import { executeDagPlan, type NodeModelInvoker } from './scheduler';
import type { BudgetLimits, FallbackPolicy, OrchestrationExecutionReport } from './types';

export interface RunMultiAgentOrchestrationParams {
  prompt: string;
  mode?: string;
  models: RegisteredAiModel[];
  requestedModelId: string;
  requestedModelName: string;
  baseSystemInstruction: string;
  extraProjectContext?: string;
  evalScoresByModel?: Record<string, number>;
  fallbackPolicy?: FallbackPolicy;
  budgetLimits?: Partial<BudgetLimits>;
  approvedNodeIds?: string[];
  hasFileAttachments?: boolean;
  trackInTaskCenter?: boolean;
  signal?: AbortSignal;
  invoker?: NodeModelInvoker;
}

export async function runMultiAgentOrchestration(
  params: RunMultiAgentOrchestrationParams
): Promise<OrchestrationExecutionReport> {
  const plan = buildExecutionDagPlan({
    prompt: params.prompt,
    mode: params.mode,
    preferredModelId: params.requestedModelId,
    fallbackPolicy: params.fallbackPolicy,
    hasFileAttachments: params.hasFileAttachments,
  });

  const taskRecord =
    params.trackInTaskCenter && !plan.simpleFastPath
      ? createLoidTask({
          kind: 'multi-agent',
          title: `Orquestração DAG (${plan.nodes.length} etapas)`,
          stageLabel: `Planejado (${plan.strategy})`,
          detail: plan.reason,
          cancellable: true,
        })
      : null;

  const report = await executeDagPlan({
    plan,
    models: params.models,
    baseSystemInstruction: params.baseSystemInstruction,
    requestedModelId: params.requestedModelId,
    requestedModelName: params.requestedModelName,
    extraProjectContext: params.extraProjectContext,
    evalScoresByModel: params.evalScoresByModel,
    budgetLimits: params.budgetLimits,
    approvedNodeIds: params.approvedNodeIds,
    signal: params.signal,
    invoker: params.invoker,
    onProgress: (state) => {
      if (!taskRecord) return;
      if (state.status === 'running') {
        updateLoidTask(taskRecord.id, {
          status: 'processing',
          stageLabel: `${state.role}: ${state.title}`,
        });
      } else if (state.status === 'awaiting_approval') {
        updateLoidTask(taskRecord.id, {
          status: 'awaiting_approval',
          stageLabel: `Aguardando aprovação: ${state.title}`,
          error: state.error,
        });
      }
    },
  });

  if (taskRecord) {
    updateLoidTask(taskRecord.id, {
      status: report.pendingApprovalGate
        ? 'awaiting_approval'
        : report.cancelled
          ? 'cancelled'
          : report.ok
            ? 'completed'
            : 'failed',
      stageLabel: report.pendingApprovalGate
        ? 'Aguardando aprovação humana'
        : report.cancelled
          ? 'Cancelado'
          : report.ok
            ? `Concluído (${report.steps.length} etapas)`
            : 'Falhou na orquestração',
      error: report.ok ? undefined : report.error,
      detail: `Chamadas: ${report.budgetState.callsUsed} · Modelo principal: ${report.usedModelName}`,
    });
  }

  return report;
}

export function getOrchestratorCapabilitiesSummary() {
  return {
    roles: listAgentDefinitions().map((d) => ({
      role: d.role,
      label: d.label,
      description: d.description,
      allowedTools: d.allowedTools,
      requiredCapabilities: d.requiredCapabilities,
      preferredTiers: d.preferredTiers,
      fallbackPolicy: d.fallbackPolicy,
      acceptanceCriteria: d.acceptanceCriteria,
      skillId: d.skillId,
    })),
    schedulerFeatures: [
      'DAG dependency execution',
      'Bounded parallel waves (<=4)',
      'Budget & retry enforcement',
      'Approval gates for mutating/external actions',
      'Shared versioned workspace patches',
    ],
  };
}
