import {
  Activity,
  Bot,
  CheckCircle2,
  FlaskConical,
  ListChecks,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Workflow,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EvalRunRecord,
  LoidModelOption,
  LoidTaskRecord,
  ObservabilityReport,
  ObservabilitySubsystemStatus,
  SkillSpec,
  WorkflowDefinition,
  WorkflowRunRecord,
} from '../types/chat';

export type OperationsHubTab = 'observability' | 'eval' | 'tasks' | 'workflows';

interface EvalPresetItem {
  id: string;
  category: string;
  label: string;
  prompt: string;
}

interface OperationsHubModalProps {
  isOpen: boolean;
  initialTab?: OperationsHubTab;
  models: LoidModelOption[];
  onObservabilityUpdate?: (status: ObservabilitySubsystemStatus) => void;
  onClose: () => void;
}

const STATUS_BADGE: Record<ObservabilitySubsystemStatus, { label: string; cls: string }> = {
  operational: { label: 'Operacional', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  degraded: { label: 'Degradado', cls: 'bg-amber-500/20 text-amber-200 border-amber-500/30' },
  unavailable: { label: 'Indisponível', cls: 'bg-[#C83249]/25 text-[#FFB4BF] border-[#C83249]/45' },
  unverified: { label: 'Não verificado', cls: 'bg-white/[0.08] text-[#9693A0] border-white/[0.12]' },
};

export function OperationsHubModal({
  isOpen,
  initialTab = 'observability',
  models,
  onObservabilityUpdate,
  onClose,
}: OperationsHubModalProps) {
  const [tab, setTab] = useState<OperationsHubTab>(initialTab);

  // Observability state
  const [obsReport, setObsReport] = useState<ObservabilityReport | null>(null);
  const [obsLoading, setObsLoading] = useState(false);
  const [obsError, setObsError] = useState('');
  const obsAbortRef = useRef<AbortController | null>(null);
  const obsReqSeqRef = useRef(0);

  // Eval Lab state
  const [evalPresets, setEvalPresets] = useState<EvalPresetItem[]>([]);
  const [evalRuns, setEvalRuns] = useState<EvalRunRecord[]>([]);
  const [evalPrompt, setEvalPrompt] = useState('');
  const [evalCategory, setEvalCategory] = useState('Comparativo Geral');
  const [evalSelectedModels, setEvalSelectedModels] = useState<string[]>([
    'omega-gpt-4o-mini',
    'gpt-5.4-mini',
    'claude-haiku-5-5',
  ]);
  const [evalRunning, setEvalRunning] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [highlightedEvalRunId, setHighlightedEvalRunId] = useState<string | null>(null);

  // Task Center state
  const [tasks, setTasks] = useState<LoidTaskRecord[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);

  // Workflows & Skills state
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRunRecord[]>([]);
  const [skills, setSkills] = useState<SkillSpec[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('wf_arch_audit');
  const [workflowInput, setWorkflowInput] = useState('');
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [workflowFeedback, setWorkflowFeedback] = useState('');
  const [newWfOpen, setNewWfOpen] = useState(false);
  const [newWfName, setNewWfName] = useState('');
  const [newWfStep1Skill, setNewWfStep1Skill] = useState('researcher');
  const [newWfStep2Approval, setNewWfStep2Approval] = useState(true);

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  // Keep selected Eval models strictly valid and never silently out-of-sync with rendered options
  const validSelectedEvalModels = useMemo(() => {
    if (models.length === 0) return evalSelectedModels.slice(0, 4);
    const modelIds = new Set(models.map((m) => m.id));
    const filtered = evalSelectedModels.filter((id) => modelIds.has(id));
    if (filtered.length > 0) return filtered.slice(0, 4);
    return models.slice(0, Math.min(3, models.length)).map((m) => m.id);
  }, [models, evalSelectedModels]);

  // Guarantee EVERY selected model is visible inside the picker so count === highlighted chips
  const evalPickerModels = useMemo(() => {
    const byId = new Map(models.map((m) => [m.id, m]));
    const picked: LoidModelOption[] = [];
    const seen = new Set<string>();
    for (const id of validSelectedEvalModels) {
      const m = byId.get(id);
      if (m && !seen.has(m.id)) {
        picked.push(m);
        seen.add(m.id);
      }
    }
    for (const m of models) {
      if (picked.length >= 10) break;
      if (!seen.has(m.id)) {
        picked.push(m);
        seen.add(m.id);
      }
    }
    return picked;
  }, [models, validSelectedEvalModels]);

  useEffect(() => {
    return () => {
      obsAbortRef.current?.abort();
    };
  }, []);

  const fetchObservability = useCallback(
    async (forceRefresh = false) => {
      obsAbortRef.current?.abort();
      const controller = new AbortController();
      obsAbortRef.current = controller;
      const reqId = ++obsReqSeqRef.current;

      setObsLoading(true);
      setObsError('');
      try {
        const res = await fetch(`/api/observability${forceRefresh ? '?refresh=1' : ''}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; report?: ObservabilityReport } | null;
        if (reqId !== obsReqSeqRef.current) return;
        if (res.ok && data?.ok && data.report) {
          setObsReport(data.report);
          onObservabilityUpdate?.(data.report.overallStatus);
        } else {
          setObsError('Não foi possível obter o diagnóstico do servidor.');
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (reqId === obsReqSeqRef.current) {
          setObsError('Falha de rede ao consultar observabilidade.');
        }
      } finally {
        if (reqId === obsReqSeqRef.current) {
          setObsLoading(false);
        }
      }
    },
    [onObservabilityUpdate]
  );

  const fetchEvalHistory = useCallback(async () => {
    const res = await fetch('/api/eval/history', { cache: 'no-store' }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as {
      ok?: boolean;
      presets?: EvalPresetItem[];
      runs?: EvalRunRecord[];
    } | null;
    if (data?.ok) {
      if (Array.isArray(data.presets)) setEvalPresets(data.presets);
      if (Array.isArray(data.runs)) setEvalRuns(data.runs);
    }
  }, []);

  const fetchTasks = useCallback(async () => {
    setTasksLoading(true);
    try {
      const res = await fetch('/api/tasks', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; tasks?: LoidTaskRecord[] } | null;
      if (res.ok && data?.ok && Array.isArray(data.tasks)) {
        setTasks(data.tasks);
      }
    } finally {
      setTasksLoading(false);
    }
  }, []);

  const fetchWorkflowsAndSkills = useCallback(async () => {
    const [wfRes, skRes] = await Promise.all([
      fetch('/api/workflows', { cache: 'no-store' }).catch(() => null),
      fetch('/api/skills', { cache: 'no-store' }).catch(() => null),
    ]);
    const wfJson = (await wfRes?.json().catch(() => null)) as {
      ok?: boolean;
      workflows?: WorkflowDefinition[];
      runs?: WorkflowRunRecord[];
    } | null;
    const skJson = (await skRes?.json().catch(() => null)) as {
      ok?: boolean;
      skills?: SkillSpec[];
    } | null;
    if (wfJson?.ok) {
      if (Array.isArray(wfJson.workflows)) {
        setWorkflows(wfJson.workflows);
        if (!wfJson.workflows.some((w) => w.id === selectedWorkflowId) && wfJson.workflows[0]) {
          setSelectedWorkflowId(wfJson.workflows[0].id);
        }
      }
      if (Array.isArray(wfJson.runs)) setWorkflowRuns(wfJson.runs);
    }
    if (skJson?.ok && Array.isArray(skJson.skills)) {
      setSkills(skJson.skills);
    }
  }, [selectedWorkflowId]);

  useEffect(() => {
    if (!isOpen) return;
    if (tab === 'observability') void fetchObservability(false);
    if (tab === 'eval') void fetchEvalHistory();
    if (tab === 'tasks') void fetchTasks();
    if (tab === 'workflows') void fetchWorkflowsAndSkills();
  }, [isOpen, tab, fetchObservability, fetchEvalHistory, fetchTasks, fetchWorkflowsAndSkills]);

  useEffect(() => {
    if (!isOpen || tab !== 'tasks') return;
    const hasActive = tasks.some((t) => t.status === 'processing' || t.status === 'queued' || t.status === 'verifying');
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      void fetchTasks();
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isOpen, tab, tasks, fetchTasks]);

  if (!isOpen) return null;

  const toggleEvalModel = (id: string) => {
    setEvalError('');
    setEvalSelectedModels((prev) => {
      const modelIds = models.length > 0 ? new Set(models.map((m) => m.id)) : null;
      const base = modelIds ? prev.filter((m) => modelIds.has(m)) : [...prev];
      if (base.includes(id)) {
        if (base.length <= 1) {
          setEvalError('Mantenha pelo menos 1 modelo selecionado.');
          return base;
        }
        return base.filter((m) => m !== id);
      }
      if (base.length >= 4) {
        setEvalError('Máximo de 4 modelos por comparação. Remova um antes de adicionar outro.');
        return base;
      }
      return [...base, id];
    });
  };

  const handleRunEval = async () => {
    if (!evalPrompt.trim() || evalRunning) return;
    if (validSelectedEvalModels.length < 1 || validSelectedEvalModels.length > 4) {
      setEvalError('Selecione de 1 a 4 modelos válidos para comparar.');
      return;
    }
    setEvalRunning(true);
    setEvalError('');
    try {
      const res = await fetch('/api/eval/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: evalCategory,
          prompt: evalPrompt.trim(),
          modelIds: validSelectedEvalModels,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; run?: EvalRunRecord } | null;
      if (!res.ok || !data?.ok || !data.run) {
        setEvalError(data?.error || 'Falha ao executar comparação.');
      } else {
        setEvalRuns((prev) => [data.run!, ...prev]);
        setHighlightedEvalRunId(data.run.id);
      }
    } catch {
      setEvalError('Erro de conexão ao rodar avaliação.');
    } finally {
      setEvalRunning(false);
    }
  };

  const handleVoteEval = async (runId: string, modelId: string) => {
    const res = await fetch('/api/eval/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, preferredModelId: modelId }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { ok?: boolean; run?: EvalRunRecord } | null;
    if (data?.ok && data.run) {
      setEvalRuns((prev) => prev.map((r) => (r.id === runId ? data.run! : r)));
    }
  };

  const handleCancelTask = async (id: string) => {
    await fetch(`/api/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST' }).catch(() => null);
    await fetchTasks();
  };

  const handleDeleteTask = async (id: string) => {
    await fetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null);
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleRunWorkflow = async () => {
    if (!workflowInput.trim() || workflowBusy) return;
    setWorkflowBusy(true);
    setWorkflowFeedback('');
    try {
      const res = await fetch('/api/workflows/run', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId: selectedWorkflowId,
          inputText: workflowInput.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        run?: WorkflowRunRecord;
      } | null;
      if (!res.ok || !data?.ok || !data.run) {
        setWorkflowFeedback(data?.error || 'Falha ao iniciar workflow.');
      } else {
        setWorkflowRuns((prev) => [data.run!, ...prev]);
        setWorkflowFeedback(
          data.run.status === 'awaiting_approval'
            ? 'Workflow pausado aguardando sua aprovação humana antes da ação externa.'
            : 'Workflow executado.'
        );
      }
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleCreateCustomWorkflow = async () => {
    if (!newWfName.trim()) return;
    setWorkflowBusy(true);
    try {
      const res = await fetch('/api/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newWfName.trim(),
          description: 'Fluxo criado na Central Operacional V3',
          steps: [
            {
              id: 'step_1',
              title: 'Análise com Skill',
              type: 'skill_task',
              skillId: newWfStep1Skill,
              requiresApproval: false,
              promptTemplate: 'Analise com rigor:\n{{input}}',
            },
            {
              id: 'step_2',
              title: newWfStep2Approval ? 'Envio Controlado (Aprovação)' : 'Síntese Final',
              type: newWfStep2Approval ? 'connector_action' : 'generate_file',
              connectorId: 'discord',
              requiresApproval: newWfStep2Approval,
              promptTemplate: '{{prev}}',
            },
          ],
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; workflow?: WorkflowDefinition } | null;
      if (data?.ok && data.workflow) {
        setNewWfOpen(false);
        setNewWfName('');
        setSelectedWorkflowId(data.workflow.id);
        await fetchWorkflowsAndSkills();
      }
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleApproveRun = async (runId: string) => {
    setWorkflowBusy(true);
    try {
      const res = await fetch(`/api/workflows/runs/${encodeURIComponent(runId)}/approve`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; run?: WorkflowRunRecord } | null;
      if (data?.ok && data.run) {
        setWorkflowRuns((prev) => prev.map((r) => (r.id === runId ? data.run! : r)));
      }
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleCancelRun = async (runId: string) => {
    const res = await fetch(`/api/workflows/runs/${encodeURIComponent(runId)}/cancel`, {
      method: 'POST',
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { ok?: boolean; run?: WorkflowRunRecord } | null;
    if (data?.ok && data.run) {
      setWorkflowRuns((prev) => prev.map((r) => (r.id === runId ? data.run! : r)));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Central Operacional LOID V3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/78 p-2.5 backdrop-blur-md sm:p-5"
    >
      <div className="loid-glass-elevated loid-animate-in flex h-[min(92dvh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#C83249]/40 bg-[#C83249]/18 text-[#E05267] sm:h-9 sm:w-9">
              <Activity className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F3F2F4] sm:text-base">
                Central Operacional V3
              </h2>
              <p className="hidden text-[11px] text-[#9693A0] sm:block">
                Observabilidade real, Eval comparativo, Fila de tarefas &amp; Workflows com Skills
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Central Operacional V3"
            className="loid-liquid-btn grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation tabs — concise labels on tiny phones so zero text gets clipped */}
        <div
          role="tablist"
          aria-label="Módulos Operacionais V3"
          className="grid shrink-0 grid-cols-4 gap-1 border-b border-white/[0.08] bg-[#0B0B11] px-2.5 py-2 sm:px-5"
        >
          {(
            [
              { id: 'observability', shortLabel: 'Saúde', label: 'Saúde', icon: ShieldCheck },
              { id: 'eval', shortLabel: 'Eval', label: 'Eval Lab', icon: FlaskConical },
              { id: 'tasks', shortLabel: 'Tarefas', label: 'Tarefas', icon: ListChecks },
              { id: 'workflows', shortLabel: 'Fluxos', label: 'Workflows', icon: Workflow },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap sm:gap-1.5 sm:px-2 sm:text-xs ${
                  active ? 'loid-liquid-accent text-white' : 'text-[#9693A0] hover:text-[#F3F2F4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3.5 pb-6 sm:p-5">
          {tab === 'observability' && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {obsReport && (
                    <span
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        STATUS_BADGE[obsReport.overallStatus].cls
                      }`}
                    >
                      Estado Geral: {STATUS_BADGE[obsReport.overallStatus].label}
                    </span>
                  )}
                  {obsReport && (
                    <span className="text-[11px] text-[#9693A0]">
                      {new Date(obsReport.checkedAt).toLocaleTimeString()}
                      {obsReport.cacheHit ? ' · cache' : ''}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void fetchObservability(true)}
                  disabled={obsLoading}
                  className="loid-liquid-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3F2F4] disabled:opacity-50"
                >
                  {obsLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 text-[#E05267]" />
                  )}
                  <span>Atualizar</span>
                </button>
              </div>

              {obsError && (
                <div className="rounded-xl border border-[#C83249]/40 bg-[#191116] px-3 py-2 text-xs text-[#FFB4BF]">
                  {obsError}
                </div>
              )}

              {obsReport && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F3F2F4]">Visão Geral</span>
                    {obsReport.traceId && (
                      <span className="font-mono text-[10px] text-[#9693A0]">{obsReport.traceId}</span>
                    )}
                  </div>
                  {obsReport.summary && (
                    <p className="text-[11px] leading-relaxed text-[#D8D8E0]">{obsReport.summary}</p>
                  )}
                  {obsReport.catalogCounts && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 font-mono text-[10px] text-[#9693A0]">
                      <span>Catalogados: {obsReport.catalogCounts.cataloged}</span>
                      <span>Configurados: {obsReport.catalogCounts.configured}</span>
                      <span className="text-emerald-300">Verificados: {obsReport.catalogCounts.verified}</span>
                      {obsReport.catalogCounts.unavailable > 0 && (
                        <span className="text-[#FFB4BF]">Indisponíveis: {obsReport.catalogCounts.unavailable}</span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {obsLoading && !obsReport ? (
                <div className="flex items-center gap-2 py-10 text-xs text-[#9693A0]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E05267]" />
                  <span>Sondando subsistemas do servidor e APIs externas…</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(obsReport?.subsystems || []).map((sub) => {
                    const badge = STATUS_BADGE[sub.status];
                    return (
                      <div
                        key={sub.id}
                        className="rounded-2xl border border-white/[0.08] bg-[#101017] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-[#F3F2F4]">{sub.name}</span>
                          <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#9693A0]">
                          <span>{sub.latencyMs !== null ? `${sub.latencyMs} ms` : 'Passivo'}</span>
                          {sub.fallbackActive && <span className="text-emerald-300">· {sub.fallbackActive}</span>}
                        </div>
                        {sub.lastError && (
                          <p className="text-[11px] text-[#FFB4BF]">Erro recente: {sub.lastError}</p>
                        )}
                        {sub.recommendation && (
                          <p className="text-[11px] leading-relaxed text-[#9693A0]">{sub.recommendation}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'eval' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#F3F2F4]">Comparativo Paralelo de Modelos</span>
                  <div className="flex flex-wrap gap-1.5">
                    {evalPresets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setEvalCategory(p.category);
                          setEvalPrompt(p.prompt);
                        }}
                        className="loid-liquid-btn rounded-lg px-2.5 py-1 text-[11px] text-[#D8D8E0] hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={evalPrompt}
                  onChange={(e) => setEvalPrompt(e.target.value)}
                  placeholder="Digite o prompt idêntico para comparar modelos reais em paralelo…"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#08080C] p-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />

                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-[#9693A0]">
                    Selecione de 1 a 4 modelos ({validSelectedEvalModels.length} escolhidos):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {evalPickerModels.map((m) => {
                      const active = validSelectedEvalModels.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleEvalModel(m.id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#C83249] bg-[#C83249]/20 text-white'
                              : 'border-white/[0.08] bg-[#08080C] text-[#9693A0] hover:text-white'
                          }`}
                        >
                          {m.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {evalError && <p className="text-xs text-[#FFB4BF]">{evalError}</p>}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!evalPrompt.trim() || evalRunning}
                    onClick={() => void handleRunEval()}
                    className="loid-liquid-accent inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    {evalRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{evalRunning ? 'Comparando em paralelo…' : 'Executar Avaliação'}</span>
                  </button>
                </div>
              </div>

              {evalRuns.map((run) => (
                <div
                  key={run.id}
                  id={`eval-run-${run.id}`}
                  className={`rounded-2xl border bg-[#101017] p-4 space-y-3 transition-colors ${
                    highlightedEvalRunId === run.id ? 'border-[#C83249]/60' : 'border-white/[0.08]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#E05267]">
                        {run.category}
                      </span>
                      <p className="mt-0.5 text-xs font-medium text-[#F3F2F4] line-clamp-2">{run.prompt}</p>
                    </div>
                    <span className="text-[11px] text-[#9693A0]">
                      {new Date(run.createdAt).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                    {run.outcomes.map((out) => {
                      const preferred = run.preferredModelId === out.modelId;
                      return (
                        <div
                          key={out.modelId}
                          className={`flex flex-col justify-between rounded-xl border p-3 ${
                            preferred
                              ? 'border-emerald-500/45 bg-emerald-500/10'
                              : 'border-white/[0.08] bg-[#08080C]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[#F3F2F4]">{out.modelName}</span>
                              <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                                {typeof out.rubricScore === 'number' && (
                                  <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[#E05267]">
                                    {out.rubricScore}/100
                                  </span>
                                )}
                                <span className="text-[#9693A0]">{out.latencyMs}ms</span>
                              </div>
                            </div>
                            {out.fallbackUsed && (
                              <p className="mt-0.5 text-[10px] text-amber-300">
                                Alternado → {out.usedModelName}
                                {out.fallbackReason ? ` (${out.fallbackReason})` : ''}
                              </p>
                            )}
                            <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-[#D8D8E0]">
                              {out.status === 'ok' ? out.output : out.error || 'Sem resposta'}
                            </pre>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.07] pt-2">
                            <span className="text-[10px] text-[#9693A0]">
                              {out.status === 'ok' ? 'Resposta medida' : 'Falhou'}
                            </span>
                            {out.status === 'ok' && (
                              <button
                                type="button"
                                onClick={() => void handleVoteEval(run.id, out.modelId)}
                                className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-semibold ${
                                  preferred
                                    ? 'bg-emerald-500/25 text-emerald-200'
                                    : 'loid-liquid-btn text-[#D8D8E0]'
                                }`}
                              >
                                <ThumbsUp className="h-3 w-3" />
                                <span>{preferred ? 'Preferido' : 'Preferir'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'tasks' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#D8D8E0]">
                  Fila Unificada de Execuções ({tasks.length})
                </p>
                <button
                  type="button"
                  onClick={() => void fetchTasks()}
                  disabled={tasksLoading}
                  className="loid-liquid-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[#F3F2F4]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${tasksLoading ? 'animate-spin text-[#E05267]' : ''}`} />
                  <span>Atualizar</span>
                </button>
              </div>

              {tasks.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-8 text-center text-xs text-[#9693A0]">
                  Nenhuma tarefa em andamento ou registrada nesta sessão ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#101017] p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#E05267]">
                            {task.kind}
                          </span>
                          <span className="truncate text-xs font-bold text-[#F3F2F4]">{task.title}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#D8D8E0]">
                          {task.stageLabel}
                          {task.detail ? ` · ${task.detail}` : ''}
                        </p>
                        {task.error && <p className="mt-0.5 text-[11px] text-[#FFB4BF]">{task.error}</p>}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                            task.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : task.status === 'failed' || task.status === 'cancelled'
                                ? 'bg-[#C83249]/20 text-[#FFB4BF]'
                                : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {task.status === 'awaiting_approval'
                            ? 'Aguardando aprovação'
                            : task.status === 'queued'
                              ? 'Enfileirado'
                              : task.status === 'verifying'
                                ? 'Verificando'
                                : task.status === 'processing'
                                  ? 'Processando'
                                  : task.status === 'partial'
                                    ? 'Parcial'
                                    : task.status === 'completed'
                                      ? 'Concluído'
                                      : task.status === 'cancelled'
                                        ? 'Cancelado'
                                        : task.status === 'failed'
                                          ? 'Falhou'
                                          : task.status}
                        </span>

                        {task.resultTab && (
                          <button
                            type="button"
                            onClick={() => {
                              if (task.resultTab === 'eval' && task.resultRefId) {
                                setHighlightedEvalRunId(task.resultRefId);
                              }
                              setTab(task.resultTab!);
                            }}
                            className="loid-liquid-btn inline-flex h-8 items-center rounded-lg px-2.5 text-[10px] font-semibold text-[#F3F2F4]"
                          >
                            Ver resultado
                          </button>
                        )}

                        {task.cancellable && (task.status === 'processing' || task.status === 'awaiting_approval') && (
                          <button
                            type="button"
                            onClick={() => void handleCancelTask(task.id)}
                            aria-label={`Cancelar tarefa ${task.title}`}
                            className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#FFB4BF]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteTask(task.id)}
                          aria-label={`Remover tarefa ${task.title}`}
                          className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#9693A0] hover:text-[#E05267]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'workflows' && (
            <div className="space-y-4">
              {/* Workflow Executor */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#F3F2F4]">Motor de Workflows &amp; Aprovação Humana</span>
                  <button
                    type="button"
                    onClick={() => setNewWfOpen((v) => !v)}
                    className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] text-[#F3F2F4]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#E05267]" />
                    <span>Novo fluxo</span>
                  </button>
                </div>

                {newWfOpen && (
                  <div className="rounded-xl border border-[#C83249]/35 bg-[#08080C] p-3 space-y-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newWfName}
                        onChange={(e) => setNewWfName(e.target.value)}
                        placeholder="Nome do workflow"
                        className="h-9 rounded-lg border border-white/[0.1] bg-[#101017] px-2.5 text-xs text-white focus:outline-none"
                      />
                      <select
                        value={newWfStep1Skill}
                        onChange={(e) => setNewWfStep1Skill(e.target.value)}
                        className="h-9 rounded-lg border border-white/[0.1] bg-[#101017] px-2.5 text-xs text-white focus:outline-none"
                      >
                        {skills.map((sk) => (
                          <option key={sk.id} value={sk.id}>
                            Skill: {sk.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[#D8D8E0]">
                      <input
                        type="checkbox"
                        checked={newWfStep2Approval}
                        onChange={(e) => setNewWfStep2Approval(e.target.checked)}
                        className="accent-[#C83249]"
                      />
                      <span>Pausar na etapa 2 exigindo aprovação humana antes de conector externo</span>
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCreateCustomWorkflow()}
                        disabled={!newWfName.trim()}
                        className="loid-liquid-accent h-8 rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-45"
                      >
                        Criar Workflow
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Selecionar workflow"
                    value={selectedWorkflowId}
                    onChange={(e) => setSelectedWorkflowId(e.target.value)}
                    className="h-10 rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
                  >
                    {workflows.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={workflowInput}
                    onChange={(e) => setWorkflowInput(e.target.value)}
                    placeholder="Descreva o contexto / pedido para este fluxo…"
                    className="h-10 rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                  />
                </div>

                {workflowFeedback && (
                  <p className="text-[11px] font-medium text-[#E05267]">{workflowFeedback}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!workflowInput.trim() || workflowBusy}
                    onClick={() => void handleRunWorkflow()}
                    className="loid-liquid-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    {workflowBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    <span>Executar Fluxo</span>
                  </button>
                </div>
              </div>

              {/* Runs with explicit human approval controls */}
              {workflowRuns.map((run) => (
                <div key={run.id} className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-[#F3F2F4]">{run.workflowName}</span>
                      <p className="text-[11px] text-[#9693A0]">{run.inputText}</p>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                        run.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : run.status === 'awaiting_approval'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-[#C83249]/20 text-[#FFB4BF]'
                      }`}
                    >
                      {run.status === 'awaiting_approval' ? 'Aguardando Aprovação' : run.status}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {run.steps.map((st) => (
                      <div
                        key={st.stepId}
                        className="rounded-xl border border-white/[0.06] bg-[#08080C] p-2.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#F3F2F4]">{st.title}</span>
                          <span className="font-mono text-[10px] text-[#9693A0]">
                            {st.usedModelName ? `${st.usedModelName} · ` : ''}
                            {st.status}
                            {st.durationMs ? ` · ${st.durationMs}ms` : ''}
                          </span>
                        </div>
                        {st.routingReason && (
                          <p className="mt-0.5 text-[10px] text-[#9693A0]">
                            Roteamento: {st.routingReason}
                          </p>
                        )}
                        {st.output && (
                          <p className="mt-1 whitespace-pre-wrap text-[#D8D8E0] line-clamp-4">{st.output}</p>
                        )}
                        {st.error && <p className="mt-1 text-[#FFB4BF]">{st.error}</p>}
                      </div>
                    ))}
                  </div>

                  {run.status === 'awaiting_approval' && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleCancelRun(run.id)}
                        className="loid-liquid-btn h-8 rounded-lg px-3 text-xs text-[#FFB4BF]"
                      >
                        Cancelar fluxo
                      </button>
                      <button
                        type="button"
                        disabled={workflowBusy}
                        onClick={() => void handleApproveRun(run.id)}
                        className="loid-liquid-accent inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Aprovar e Executar</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* Registered Skills */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F3F2F4]">
                  <Bot className="h-4 w-4 text-[#E05267]" />
                  <span>Skills Especializadas ({skills.length})</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {skills.map((sk) => (
                    <div key={sk.id} className="rounded-xl border border-white/[0.07] bg-[#08080C] p-3">
                      <p className="text-xs font-semibold text-[#F3F2F4]">{sk.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#9693A0]">{sk.description}</p>
                      <p className="mt-1.5 font-mono text-[10px] text-[#E05267]">
                        Ferramentas: {sk.allowedTools.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
