import crypto from 'node:crypto';
import type {
  ExpandedAgentRole,
  WorkflowDefinition,
  WorkflowRunRecord,
  WorkflowRunStepState,
  WorkflowStepSpec,
} from '../src/types/chat';
import { executeConnectorAction, invokeBuiltinModelWithTelemetry } from './aiService';
import { getMergedFieldsWithVaultSecrets } from './connectorVault';
import { getEvalLeaderboardByCategory } from './evalLabService';
import { SKILL_REGISTRY, validateSkillToolPermission } from './intelligenceCore';
import { getUnifiedModelsSnapshot } from './modelRegistry';
import { selectBestModelForTask } from './orchestrator/modelRouter';
import type { RequiredModelCapabilities } from './orchestrator/types';
import { createTaskRecord, updateTaskRecord } from './taskCenterService';

export const BUILT_IN_WORKFLOW_TEMPLATES: WorkflowDefinition[] = [
  {
    id: 'wf_arch_audit',
    name: 'Auditoria Técnica + Checklist',
    description: 'Analisa o pedido com a skill Desenvolvedor React, resume riscos e gera um checklist acionável.',
    createdAt: 1735689600000,
    steps: [
      {
        id: 'step_analyze',
        title: 'Diagnóstico Técnico',
        type: 'skill_task',
        role: 'FRONTEND_DEVELOPER',
        skillId: 'developer-react',
        fallbackPolicy: 'compatible',
        requiredCapabilities: { code: true, files: true },
        requiresApproval: false,
        promptTemplate: 'Analise tecnicamente e liste riscos/oportunidades para:\n{{input}}',
      },
      {
        id: 'step_checklist',
        title: 'Checklist de Entrega',
        type: 'generate_file',
        role: 'ARCHITECT',
        skillId: 'developer-react',
        fallbackPolicy: 'compatible',
        requiredCapabilities: { reasoning: true, files: true },
        requiresApproval: false,
        promptTemplate:
          'Com base na análise abaixo, gere um checklist técnico Markdown objetivo (máx 10 itens):\n{{prev}}',
      },
    ],
  },
  {
    id: 'wf_seo_plan',
    name: 'Plano SEO & Design Editorial',
    description: 'Combina pesquisa de segmento e auditoria SEO/UX para orientar criação de sites no LOID Studios.',
    createdAt: 1735689600000,
    steps: [
      {
        id: 'step_research',
        title: 'Mapeamento de Segmento',
        type: 'skill_task',
        role: 'RESEARCHER',
        skillId: 'researcher',
        fallbackPolicy: 'compatible',
        requiresApproval: false,
        promptTemplate: 'Defina público, tom visual e seções essenciais para:\n{{input}}',
      },
      {
        id: 'step_seo',
        title: 'Especificação SEO & Meta Tags',
        type: 'skill_task',
        role: 'QA_ENGINEER',
        skillId: 'seo-specialist',
        fallbackPolicy: 'compatible',
        requiredCapabilities: { reasoning: true },
        requiresApproval: false,
        promptTemplate:
          'Gere título SEO, meta description (<155 chars) e estrutura H1/H2 para o briefing:\n{{prev}}',
      },
    ],
  },
  {
    id: 'wf_doc_notify',
    name: 'Resumo & Envio Controlado (Aprovação)',
    description:
      'Resume o conteúdo e pausa obrigatoriamente antes de disparar qualquer conector externo.',
    createdAt: 1735689600000,
    steps: [
      {
        id: 'step_summarize',
        title: 'Síntese Executiva',
        type: 'skill_task',
        role: 'DOCUMENTATION_AGENT',
        skillId: 'document-analyst',
        fallbackPolicy: 'compatible',
        requiresApproval: false,
        promptTemplate: 'Resuma em 4 tópicos curtos prontos para compartilhamento:\n{{input}}',
      },
      {
        id: 'step_dispatch',
        title: 'Disparo Externo via Conector',
        type: 'connector_action',
        role: 'SUPERVISOR',
        connectorId: 'discord',
        requiresApproval: true,
        promptTemplate: '{{prev}}',
      },
    ],
  },
];

const globalWfState = globalThis as typeof globalThis & {
  __loidCustomWorkflows?: WorkflowDefinition[];
  __loidWorkflowRuns?: Map<string, WorkflowRunRecord>;
};

const customWorkflows = (globalWfState.__loidCustomWorkflows ??= []);
const workflowRuns = (globalWfState.__loidWorkflowRuns ??= new Map());

export function listWorkflows(): WorkflowDefinition[] {
  return [...BUILT_IN_WORKFLOW_TEMPLATES, ...customWorkflows];
}

export function listWorkflowRuns(): WorkflowRunRecord[] {
  return Array.from(workflowRuns.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 30);
}

export function inferWorkflowStepRole(step: WorkflowStepSpec): ExpandedAgentRole {
  if (step.role) return step.role;
  if (step.skillId === 'developer-react') return 'FRONTEND_DEVELOPER';
  if (step.skillId === 'game-engineer') return 'GAME_ENGINEER';
  if (step.skillId === 'seo-specialist') return 'QA_ENGINEER';
  if (step.skillId === 'ui-designer') return 'DESIGNER';
  if (step.skillId === 'document-analyst') return 'DOCUMENTATION_AGENT';
  if (step.skillId === 'researcher') return 'RESEARCHER';
  if (step.type === 'generate_file') return 'DEVELOPER';
  if (step.type === 'analyze') return 'ARCHITECT';
  return 'SUPERVISOR';
}

export function createCustomWorkflow(input: {
  name: string;
  description?: string;
  steps: WorkflowStepSpec[];
}): { ok: true; workflow: WorkflowDefinition } | { ok: false; error: string } {
  const name = String(input.name || '').trim().slice(0, 80);
  if (!name || !Array.isArray(input.steps) || input.steps.length === 0) {
    return { ok: false, error: 'Informe um nome e pelo menos 1 etapa para o workflow.' };
  }

  const sanitizedSteps: WorkflowStepSpec[] = input.steps.slice(0, 6).map((s, idx) => ({
    id: s.id || `step_${idx + 1}`,
    title: String(s.title || `Etapa ${idx + 1}`).slice(0, 70),
    type: s.type || 'analyze',
    role: s.role,
    skillId: s.skillId,
    connectorId: s.connectorId,
    preferredModelId: s.preferredModelId,
    fallbackPolicy: s.fallbackPolicy || 'compatible',
    requiredCapabilities: s.requiredCapabilities,
    requiresApproval: s.type === 'connector_action' ? true : Boolean(s.requiresApproval),
    promptTemplate: String(s.promptTemplate || '{{input}}').slice(0, 2000),
  }));

  const wf: WorkflowDefinition = {
    id: `wf_custom_${crypto.randomBytes(4).toString('hex')}`,
    name,
    description: String(input.description || 'Workflow personalizado').slice(0, 180),
    steps: sanitizedSteps,
    createdAt: Date.now(),
  };
  customWorkflows.unshift(wf);
  if (customWorkflows.length > 20) customWorkflows.length = 20;
  return { ok: true, workflow: wf };
}

async function executeSingleWorkflowStep(
  stepDef: WorkflowStepSpec,
  inputText: string,
  prevOutput: string,
  vaultSessionId?: string
): Promise<{
  ok: boolean;
  output: string;
  error?: string;
  usedModelId?: string;
  usedModelName?: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed?: boolean;
  routingReason?: string;
}> {
  const compiledPrompt = stepDef.promptTemplate
    .replace(/\{\{input\}\}/g, inputText)
    .replace(/\{\{prev\}\}/g, prevOutput || inputText);

  if (stepDef.type === 'connector_action') {
    const connectorId = (stepDef.connectorId || 'webhook').trim().toLowerCase();
    const fields = vaultSessionId
      ? getMergedFieldsWithVaultSecrets(vaultSessionId, connectorId, undefined)
      : {};
    const execRes = await executeConnectorAction({
      connectorId,
      action: 'send',
      fields,
      message: compiledPrompt.slice(0, 1800),
      confirmed: true,
    });
    return {
      ok: execRes.ok,
      output: execRes.message,
      ...(execRes.ok ? {} : { error: execRes.message }),
    };
  }

  let sys = 'Você executa etapas objetivas de um workflow profissional do LOID AI.';
  if (stepDef.skillId) {
    const skill = SKILL_REGISTRY.find((s) => s.id === stepDef.skillId);
    if (skill) {
      if (stepDef.type === 'generate_file') {
        const perm = validateSkillToolPermission(skill.id, 'workspace_files');
        if (!perm.allowed && !skill.allowedTools.includes('export_markdown')) {
          return { ok: false, output: '', error: perm.reason || 'Ferramenta não permitida para esta skill.' };
        }
      }
      sys = `${skill.instruction}\nCritérios: ${skill.qualityCriteria.join('; ')}.`;
    }
  }

  // Dynamic routing using Model Registry 2.0 + Eval Leaderboard instead of hardcoded modelId
  const role = inferWorkflowStepRole(stepDef);
  const snapshot = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false });
  const requiredCapabilities: RequiredModelCapabilities = {
    ...(stepDef.requiredCapabilities || {}),
    ...(stepDef.type === 'generate_file' ? { files: true } : {}),
  };

  const routing = selectBestModelForTask({
    models: snapshot.models,
    role,
    preferredModelId: stepDef.preferredModelId,
    requiredCapabilities,
    fallbackPolicy: stepDef.fallbackPolicy || 'compatible',
    evalScoresByModel: getEvalLeaderboardByCategory(),
  });

  if (!routing.ok || routing.fallbackChain.length === 0) {
    return {
      ok: false,
      output: '',
      error: routing.error || 'Nenhum modelo elegível para esta etapa do workflow.',
      routingReason: routing.rationale,
    };
  }

  const maxAttempts = stepDef.fallbackPolicy === 'none' || stepDef.fallbackPolicy === 'strict' ? 1 : 3;
  const attemptsChain = routing.fallbackChain.slice(0, maxAttempts);
  let lastError = 'Falha na etapa de IA.';

  for (let i = 0; i < attemptsChain.length; i++) {
    const candidate = attemptsChain[i];
    const aiRes = await invokeBuiltinModelWithTelemetry({
      modelId: candidate.id,
      prompt: compiledPrompt,
      systemInstruction: sys,
      timeoutMs: 11_000,
    });

    if (aiRes.ok) {
      const usedFallback =
        routing.fallbackUsed ||
        i > 0 ||
        Boolean(stepDef.preferredModelId && candidate.id !== stepDef.preferredModelId);
      return {
        ok: true,
        output: aiRes.text,
        usedModelId: aiRes.usedModelId,
        usedModelName: aiRes.usedModelName,
        providerId: aiRes.providerId || candidate.providerId,
        adapterId: aiRes.adapterId || candidate.adapterId,
        fallbackUsed: usedFallback,
        routingReason:
          i > 0
            ? `Fallback automático para "${aiRes.usedModelName}" após falha no candidato anterior.`
            : routing.rationale,
      };
    }
    lastError = aiRes.error || `${candidate.name} indisponível.`;
  }

  return {
    ok: false,
    output: '',
    error: lastError,
    routingReason: routing.rationale,
  };
}

async function advanceRunFromCurrentIndex(
  run: WorkflowRunRecord,
  wf: WorkflowDefinition,
  vaultSessionId?: string
): Promise<WorkflowRunRecord> {
  let prevOutput = '';
  for (let i = 0; i < run.currentStepIndex; i++) {
    if (run.steps[i]?.output) prevOutput = run.steps[i].output || prevOutput;
  }

  while (run.currentStepIndex < wf.steps.length) {
    const stepDef = wf.steps[run.currentStepIndex];
    const stepState = run.steps[run.currentStepIndex];
    if (!stepDef || !stepState) break;

    if (stepDef.requiresApproval || stepDef.type === 'connector_action') {
      if (stepState.status !== 'completed') {
        stepState.status = 'awaiting_approval';
        run.status = 'awaiting_approval';
        run.updatedAt = Date.now();
        updateTaskRecord(run.id, {
          status: 'awaiting_approval',
          stageLabel: `Aguardando aprovação: ${stepDef.title}`,
          detail: stepDef.connectorId ? `Conector: ${stepDef.connectorId}` : undefined,
        });
        return run;
      }
    }

    stepState.status = 'running';
    run.status = 'running';
    run.updatedAt = Date.now();
    const start = Date.now();

    const stepRes = await executeSingleWorkflowStep(stepDef, run.inputText, prevOutput, vaultSessionId);
    stepState.durationMs = Date.now() - start;
    stepState.usedModelId = stepRes.usedModelId;
    stepState.usedModelName = stepRes.usedModelName;
    stepState.providerId = stepRes.providerId;
    stepState.adapterId = stepRes.adapterId;
    stepState.fallbackUsed = stepRes.fallbackUsed;
    stepState.routingReason = stepRes.routingReason;

    if (!stepRes.ok) {
      stepState.status = 'failed';
      stepState.error = stepRes.error || 'Erro ao executar etapa.';
      run.status = 'failed';
      run.updatedAt = Date.now();
      updateTaskRecord(run.id, {
        status: 'failed',
        stageLabel: `Falha em ${stepDef.title}`,
        error: stepState.error,
      });
      return run;
    }

    stepState.status = 'completed';
    stepState.output = stepRes.output;
    prevOutput = stepRes.output;
    run.currentStepIndex += 1;
    run.updatedAt = Date.now();
  }

  run.status = 'completed';
  run.updatedAt = Date.now();
  updateTaskRecord(run.id, {
    status: 'completed',
    stageLabel: 'Workflow concluído',
    cancellable: false,
  });
  return run;
}

export async function startWorkflowRun(input: {
  workflowId: string;
  inputText: string;
  connectorOverride?: string;
  vaultSessionId?: string;
}): Promise<{ ok: true; run: WorkflowRunRecord } | { ok: false; status: number; error: string }> {
  const wf = listWorkflows().find((w) => w.id === input.workflowId);
  if (!wf) {
    return { ok: false, status: 404, error: 'Workflow não encontrado.' };
  }
  const cleanInput = String(input.inputText || '').trim();
  if (!cleanInput) {
    return { ok: false, status: 400, error: 'Informe um texto/briefing inicial para executar o workflow.' };
  }

  const effectiveWf: WorkflowDefinition = input.connectorOverride
    ? {
        ...wf,
        steps: wf.steps.map((s) =>
          s.type === 'connector_action' ? { ...s, connectorId: input.connectorOverride } : s
        ),
      }
    : wf;

  const now = Date.now();
  const runId = `wfrun_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const steps: WorkflowRunStepState[] = effectiveWf.steps.map((s) => ({
    stepId: s.id,
    title: s.title,
    type: s.type,
    status: 'pending',
  }));

  const run: WorkflowRunRecord = {
    id: runId,
    workflowId: effectiveWf.id,
    workflowName: effectiveWf.name,
    status: 'running',
    inputText: cleanInput.slice(0, 4000),
    currentStepIndex: 0,
    steps,
    createdAt: now,
    updatedAt: now,
  };
  workflowRuns.set(runId, run);
  createTaskRecord({
    id: runId,
    kind: 'workflow',
    title: `Workflow: ${effectiveWf.name}`,
    status: 'processing',
    stageLabel: 'Executando etapas iniciais',
    cancellable: true,
  });

  await advanceRunFromCurrentIndex(run, effectiveWf, input.vaultSessionId);
  return { ok: true, run };
}

export async function approveWorkflowRun(
  runId: string,
  vaultSessionId?: string
): Promise<{ ok: true; run: WorkflowRunRecord } | { ok: false; status: number; error: string }> {
  const run = workflowRuns.get(runId);
  if (!run) {
    return { ok: false, status: 404, error: 'Execução de workflow não encontrada.' };
  }
  if (run.status !== 'awaiting_approval') {
    return { ok: false, status: 400, error: 'Este workflow não está aguardando aprovação.' };
  }

  const wf = listWorkflows().find((w) => w.id === run.workflowId);
  if (!wf) {
    return { ok: false, status: 404, error: 'Definição do workflow não encontrada.' };
  }

  const stepDef = wf.steps[run.currentStepIndex];
  const stepState = run.steps[run.currentStepIndex];
  if (!stepDef || !stepState) {
    return { ok: false, status: 400, error: 'Etapa pendente inválida.' };
  }

  let prevOutput = '';
  for (let i = 0; i < run.currentStepIndex; i++) {
    if (run.steps[i]?.output) prevOutput = run.steps[i].output || prevOutput;
  }

  stepState.status = 'running';
  run.status = 'running';
  const start = Date.now();
  const res = await executeSingleWorkflowStep(stepDef, run.inputText, prevOutput, vaultSessionId);
  stepState.durationMs = Date.now() - start;
  stepState.usedModelId = res.usedModelId;
  stepState.usedModelName = res.usedModelName;
  stepState.providerId = res.providerId;
  stepState.adapterId = res.adapterId;
  stepState.fallbackUsed = res.fallbackUsed;
  stepState.routingReason = res.routingReason;

  if (!res.ok) {
    stepState.status = 'failed';
    stepState.error = res.error || 'Falha após aprovação.';
    run.status = 'failed';
    run.updatedAt = Date.now();
    updateTaskRecord(run.id, {
      status: 'failed',
      stageLabel: `Falha em ${stepDef.title}`,
      error: stepState.error,
    });
    return { ok: true, run };
  }

  stepState.status = 'completed';
  stepState.output = res.output;
  run.currentStepIndex += 1;
  run.updatedAt = Date.now();

  await advanceRunFromCurrentIndex(run, wf, vaultSessionId);
  return { ok: true, run };
}

export function cancelWorkflowRun(runId: string): WorkflowRunRecord | null {
  const run = workflowRuns.get(runId);
  if (!run) return null;
  run.status = 'cancelled';
  run.updatedAt = Date.now();
  for (const s of run.steps) {
    if (s.status === 'pending' || s.status === 'running' || s.status === 'awaiting_approval') {
      s.status = 'cancelled';
    }
  }
  updateTaskRecord(run.id, {
    status: 'cancelled',
    stageLabel: 'Workflow cancelado pelo usuário',
    cancellable: false,
  });
  return run;
}
