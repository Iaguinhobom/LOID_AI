import crypto from 'node:crypto';
import type { EvalModelOutcome, EvalRunRecord } from '../src/types/chat';
import { invokeBuiltinModelWithTelemetry } from './aiService';
import { runBoundedParallel } from './intelligenceCore';
import { resolveExecutableModelStrict } from './modelRegistry';

const globalEvalState = globalThis as typeof globalThis & {
  __loidEvalHistory?: EvalRunRecord[];
};

const evalHistory = (globalEvalState.__loidEvalHistory ??= []);
const evalListeners = new Set<(history: EvalRunRecord[]) => void>();

export function onEvalHistoryChange(listener: (history: EvalRunRecord[]) => void): () => void {
  evalListeners.add(listener);
  return () => evalListeners.delete(listener);
}

export function hydrateEvalHistory(records: EvalRunRecord[]): void {
  if (!Array.isArray(records) || records.length === 0) return;
  const existingIds = new Set(evalHistory.map((r) => r.id));
  for (const r of records) {
    if (r?.id && !existingIds.has(r.id)) {
      evalHistory.push(r);
      existingIds.add(r.id);
    }
  }
  evalHistory.sort((a, b) => b.createdAt - a.createdAt);
  if (evalHistory.length > 35) evalHistory.length = 35;
}

function notifyEvalChanged() {
  for (const l of evalListeners) {
    try {
      l([...evalHistory]);
    } catch {
      // ignore
    }
  }
}

export const EVAL_PROMPT_PRESETS: Array<{ id: string; category: string; label: string; prompt: string }> = [
  {
    id: 'code-ts',
    category: 'Código TypeScript',
    label: 'Função debounce tipada com AbortSignal',
    prompt:
      'Escreva uma função utilitária TypeScript `debounceAsync` com generics, suporte a cancelamento via AbortSignal e tratamento seguro de erros. Seja conciso e técnico.',
  },
  {
    id: 'bugfix-edge',
    category: 'Correção de Bugs',
    label: 'Race condition em fetch com AbortController',
    prompt:
      'Explique e corrija em TypeScript uma race condition clássica ao digitar rápido em busca assíncrona no React quando respostas antigas chegam depois das novas.',
  },
  {
    id: 'reasoning',
    category: 'Raciocínio & Arquitetura',
    label: 'Trade-offs KV vs R2 vs D1 na Edge',
    prompt:
      'Compare em 5 pontos práticos quando usar Cloudflare KV, R2 e armazenamento local para publicar sites multi-arquivo gerados por usuários.',
  },
  {
    id: 'ptbr-copy',
    category: 'Português & Síntese',
    label: 'Plano de lançamento enxuto',
    prompt:
      'Crie um plano objetivo de 4 etapas para lançar um SaaS brasileiro B2B de automação sem orçamento inicial de mídia paga.',
  },
  {
    id: 'ux-qa',
    category: 'Design, UX & SEO',
    label: 'Auditoria responsiva 360px + acessibilidade',
    prompt:
      'Liste 6 verificações práticas essenciais para garantir contraste AA, alvos táteis >= 44px e zero overflow horizontal em 360px em uma landing page.',
  },
];

export function scoreEvalOutputRubric(params: {
  output: string;
  latencyMs: number;
  prompt: string;
  status: 'ok' | 'error';
}): {
  rubricScore: number;
  rubricBreakdown: {
    completeness: number;
    formatFidelity: number;
    technicalSignals: number;
    latencyScore: number;
  };
} {
  if (params.status !== 'ok' || !params.output.trim()) {
    return {
      rubricScore: 0,
      rubricBreakdown: { completeness: 0, formatFidelity: 0, technicalSignals: 0, latencyScore: 0 },
    };
  }

  const text = params.output.trim();
  const len = text.length;
  const completeness = len >= 900 ? 30 : len >= 400 ? 25 : len >= 150 ? 18 : 10;

  const hasStructure = /```|\n\s*[-*1-9]\.?\s|\n#{1,3}\s/.test(text);
  const formatFidelity = hasStructure ? 25 : len > 200 ? 18 : 12;

  const asksCode = /\b(typescript|fun[çc][aã]o|race|c[oó]digo|react|abort)\b/i.test(params.prompt);
  let technicalSignals = 15;
  if (asksCode) {
    technicalSignals = /```|function|const\s+|export\s+|AbortSignal|interface\s+|type\s+/.test(text) ? 25 : 10;
  } else if (/\b(compare|etapas|verifica[çc][õo]es|trade-off)\b/i.test(params.prompt)) {
    const bulletCount = (text.match(/(?:^|\n)\s*(?:[-*]|\d+\.)\s+/g) || []).length;
    technicalSignals = bulletCount >= 3 ? 25 : 14;
  }

  const latencyScore =
    params.latencyMs <= 1800 ? 20 : params.latencyMs <= 3500 ? 16 : params.latencyMs <= 6500 ? 11 : 6;

  return {
    rubricScore: Math.min(100, completeness + formatFidelity + technicalSignals + latencyScore),
    rubricBreakdown: {
      completeness,
      formatFidelity,
      technicalSignals,
      latencyScore,
    },
  };
}

export function getEvalLeaderboardByCategory(category?: string): Record<string, number> {
  const agg = new Map<string, { total: number; count: number }>();
  for (const run of evalHistory) {
    if (category && run.category.toLowerCase() !== category.toLowerCase()) continue;
    for (const out of run.outcomes) {
      if (out.status !== 'ok') continue;
      const modelId = out.usedModelId || out.modelId;
      const score = typeof out.rubricScore === 'number' ? out.rubricScore : 65;
      const cur = agg.get(modelId) || { total: 0, count: 0 };
      cur.total += score + (run.preferredModelId === modelId ? 8 : 0);
      cur.count += 1;
      agg.set(modelId, cur);
    }
  }
  const result: Record<string, number> = {};
  for (const [id, data] of agg.entries()) {
    result[id] = Math.round(data.total / data.count);
  }
  return result;
}

export function listEvalHistory(): EvalRunRecord[] {
  return [...evalHistory].sort((a, b) => b.createdAt - a.createdAt).slice(0, 25);
}

export function voteEvalRun(runId: string, preferredModelId: string): EvalRunRecord | null {
  const target = evalHistory.find((r) => r.id === runId);
  if (!target) return null;
  target.preferredModelId = preferredModelId;
  notifyEvalChanged();
  return target;
}

export async function runParallelModelEvaluation(input: {
  category?: string;
  prompt: string;
  modelIds?: string[];
  signal?: AbortSignal;
}): Promise<{ ok: true; run: EvalRunRecord } | { ok: false; error: string }> {
  const cleanPrompt = String(input.prompt || '').trim();
  if (!cleanPrompt || cleanPrompt.length > 6000) {
    return { ok: false, error: 'Informe um prompt válido (até 6.000 caracteres) para avaliar.' };
  }

  const rawIds =
    Array.isArray(input.modelIds) && input.modelIds.length > 0
      ? input.modelIds
      : ['gpt-5.4-mini', 'claude-haiku-5-5', 'qwen3.8-27b'];
  const uniqueIds = Array.from(
    new Set(rawIds.map((id) => String(id || '').trim()).filter(Boolean))
  ).slice(0, 4);

  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Selecione ao menos 1 modelo para comparar.' };
  }

  const outcomes = await runBoundedParallel<string, EvalModelOutcome>(
    uniqueIds,
    2,
    async (modelId) => {
      const strict = resolveExecutableModelStrict(modelId);
      if (!strict.ok) {
        return {
          modelId,
          modelName: modelId,
          fallbackUsed: false,
          latencyMs: 0,
          status: 'error',
          output: '',
          error: strict.error,
          rubricScore: 0,
        };
      }

      const res = await invokeBuiltinModelWithTelemetry({
        modelId: strict.model.id,
        prompt: cleanPrompt,
        timeoutMs: 11_000,
        signal: input.signal,
      });

      const rubric = scoreEvalOutputRubric({
        output: res.text,
        latencyMs: res.latencyMs,
        prompt: cleanPrompt,
        status: res.ok ? 'ok' : 'error',
      });

      return {
        modelId: strict.model.id,
        modelName: strict.model.name,
        usedModelId: res.usedModelId,
        usedModelName: res.usedModelName,
        providerId: res.providerId,
        adapterId: res.adapterId,
        fallbackUsed: res.fallbackUsed,
        ...(strict.resolvedViaAlias ? { fallbackReason: `Alias resolvido: ${strict.aliasOf} -> ${strict.model.id}` } : {}),
        latencyMs: res.latencyMs,
        status: res.ok ? 'ok' : 'error',
        output: res.ok ? res.text.slice(0, 6000) : '',
        ...(res.error ? { error: res.error } : {}),
        rubricScore: rubric.rubricScore,
        rubricBreakdown: rubric.rubricBreakdown,
      };
    }
  );

  const run: EvalRunRecord = {
    id: `eval_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    category: String(input.category || 'Comparativo Geral').slice(0, 60),
    prompt: cleanPrompt,
    createdAt: Date.now(),
    outcomes,
  };

  evalHistory.unshift(run);
  if (evalHistory.length > 25) evalHistory.length = 25;
  notifyEvalChanged();

  return { ok: true, run };
}
