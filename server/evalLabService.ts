import crypto from 'node:crypto';
import type { EvalModelOutcome, EvalRunRecord } from '../src/types/chat';
import { invokeBuiltinModelWithTelemetry, resolveBuiltinAiModel } from './aiService';
import { runBoundedParallel } from './intelligenceCore';

const globalEvalState = globalThis as typeof globalThis & {
  __loidEvalHistory?: EvalRunRecord[];
};

const evalHistory = (globalEvalState.__loidEvalHistory ??= []);

export const EVAL_PROMPT_PRESETS: Array<{ id: string; category: string; label: string; prompt: string }> = [
  {
    id: 'code-ts',
    category: 'Código TypeScript',
    label: 'Função debounce tipada com AbortSignal',
    prompt:
      'Escreva uma função utilitária TypeScript `debounceAsync` com generics, suporte a cancelamento via AbortSignal e tratamento seguro de erros. Seja conciso e técnico.',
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
];

export function listEvalHistory(): EvalRunRecord[] {
  return [...evalHistory].sort((a, b) => b.createdAt - a.createdAt).slice(0, 25);
}

export function voteEvalRun(runId: string, preferredModelId: string): EvalRunRecord | null {
  const target = evalHistory.find((r) => r.id === runId);
  if (!target) return null;
  target.preferredModelId = preferredModelId;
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
      const resolved = resolveBuiltinAiModel(modelId);
      const res = await invokeBuiltinModelWithTelemetry({
        modelId: resolved.id,
        prompt: cleanPrompt,
        timeoutMs: 11_000,
        signal: input.signal,
      });
      return {
        modelId: resolved.id,
        modelName: resolved.name,
        usedModelId: res.usedModelId,
        usedModelName: res.usedModelName,
        fallbackUsed: res.fallbackUsed,
        latencyMs: res.latencyMs,
        status: res.ok ? 'ok' : 'error',
        output: res.ok ? res.text.slice(0, 6000) : '',
        ...(res.error ? { error: res.error } : {}),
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

  return { ok: true, run };
}
