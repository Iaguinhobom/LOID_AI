import type { ExpandedAgentRole, ModelAvailability } from '../../src/types/chat';
import type { RegisteredAiModel } from '../modelRegistry';
import { getAgentDefinition } from './agentRegistry';
import type {
  FallbackPolicy,
  RequiredModelCapabilities,
  RoutingCandidateScore,
  RoutingDecision,
} from './types';

export interface RouteModelRequest {
  models: RegisteredAiModel[];
  role: ExpandedAgentRole;
  preferredModelId?: string;
  requiredCapabilities?: RequiredModelCapabilities;
  fallbackPolicy?: FallbackPolicy;
  excludeModelIds?: string[];
  /** Optional historical Eval Lab quality scores (0..100) keyed by modelId */
  evalScoresByModel?: Record<string, number>;
}

const AVAILABILITY_SCORES: Record<ModelAvailability, number> = {
  verified: 45,
  configured: 22,
  probing: 12,
  unverified: 10,
  degraded: -25,
  unavailable: -999,
  unsupported: -999,
};

export function modelSatisfiesCapabilities(
  model: RegisteredAiModel,
  req: RequiredModelCapabilities
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (model.entityKind === 'media-tool' || model.kind === 'imagine' || model.kind === 'video') {
    missing.push('chat-inference');
  }
  if (req.vision && !model.supportsVision) {
    missing.push('vision');
  }
  if (req.files && !model.supportsFileReading) {
    missing.push('files');
  }
  if (req.reasoning && !model.supportsReasoning) {
    missing.push('reasoning');
  }
  if (req.code && model.tier !== 'code' && !model.supportsReasoning && model.id !== 'gpt-5.4-mini' && model.id !== 'claude-haiku-5-5') {
    missing.push('code');
  }
  if (req.structuredOutput && model.supportsStructuredOutput === false) {
    missing.push('structuredOutput');
  }
  if (req.sessionMemory && !model.supportsSessionMemory) {
    missing.push('sessionMemory');
  }
  return { ok: missing.length === 0, missing };
}

export function selectBestModelForTask(req: RouteModelRequest): RoutingDecision {
  const agentDef = getAgentDefinition(req.role);
  const policy = req.fallbackPolicy ?? agentDef.fallbackPolicy;
  const mergedCaps: RequiredModelCapabilities = {
    ...agentDef.requiredCapabilities,
    ...(req.requiredCapabilities || {}),
  };
  const excluded = new Set(req.excludeModelIds || []);

  if (req.preferredModelId) {
    const preferred = req.models.find(
      (m) => m.id === req.preferredModelId || m.canonicalId === req.preferredModelId
    );

    if (policy === 'none' || policy === 'strict') {
      if (!preferred) {
        return {
          ok: false,
          fallbackChain: [],
          requestedPreferredId: req.preferredModelId,
          fallbackUsed: false,
          rationale: `Política "${policy}" recusou fallback: modelo preferido "${req.preferredModelId}" não encontrado.`,
          scoredCandidates: [],
          error: `Modelo "${req.preferredModelId}" não encontrado para política estrita.`,
        };
      }
      if (preferred.availability === 'unavailable' || preferred.availability === 'unsupported') {
        return {
          ok: false,
          fallbackChain: [],
          requestedPreferredId: req.preferredModelId,
          fallbackUsed: false,
          rationale: `Política "${policy}" recusou fallback: "${preferred.name}" está ${preferred.availability}.`,
          scoredCandidates: [],
          error: `"${preferred.name}" indisponível (${preferred.availabilityReason}).`,
        };
      }
      const capCheck = modelSatisfiesCapabilities(preferred, mergedCaps);
      if (!capCheck.ok) {
        return {
          ok: false,
          fallbackChain: [],
          requestedPreferredId: req.preferredModelId,
          fallbackUsed: false,
          rationale: `Política "${policy}" bloqueou "${preferred.name}" por falta de capacidades: ${capCheck.missing.join(', ')}.`,
          scoredCandidates: [],
          error: `"${preferred.name}" não atende aos requisitos (${capCheck.missing.join(', ')}).`,
        };
      }
      return {
        ok: true,
        selectedModel: preferred,
        fallbackChain: [preferred],
        requestedPreferredId: req.preferredModelId,
        fallbackUsed: false,
        providerId: preferred.providerId,
        adapterId: preferred.adapterId,
        rationale: `Selecionado diretamente "${preferred.name}" em política ${policy}.`,
        scoredCandidates: [
          {
            modelId: preferred.id,
            modelName: preferred.name,
            providerId: preferred.providerId,
            adapterId: preferred.adapterId,
            score: 100,
            reasons: ['preferred-strict-match'],
          },
        ],
      };
    }
  }

  const scored: Array<{ model: RegisteredAiModel; entry: RoutingCandidateScore }> = [];

  for (const model of req.models) {
    if (excluded.has(model.id)) continue;
    if (model.availability === 'unavailable' || model.availability === 'unsupported') continue;

    const capCheck = modelSatisfiesCapabilities(model, mergedCaps);
    if (!capCheck.ok) continue;

    let score = AVAILABILITY_SCORES[model.availability] ?? 0;
    const reasons: string[] = [`avail:${model.availability}(${score})`];

    // Tier affinity for this role
    const tierIndex = agentDef.preferredTiers.indexOf(model.tier);
    if (tierIndex !== -1) {
      const boost = Math.max(8, 28 - tierIndex * 8);
      score += boost;
      reasons.push(`tier:${model.tier}(+${boost})`);
    }

    // Core origin is often slower or blocked by CF1000 unless verified live; give measured or active Neural slight stability boost
    if (model.origin === 'neural' && model.availability !== 'degraded') {
      score += 8;
      reasons.push('neural-active(+8)');
    }

    if (typeof model.lastProbeLatencyMs === 'number' && model.lastProbeLatencyMs > 0) {
      if (model.lastProbeLatencyMs <= 1800) {
        score += 12;
        reasons.push(`fast-latency:${model.lastProbeLatencyMs}ms(+12)`);
      } else if (model.lastProbeLatencyMs >= 4500) {
        score -= 10;
        reasons.push(`slow-latency:${model.lastProbeLatencyMs}ms(-10)`);
      }
    }

    const evalScore = req.evalScoresByModel?.[model.id];
    if (typeof evalScore === 'number' && evalScore > 0) {
      const evalBoost = Math.round((evalScore - 50) * 0.3);
      score += evalBoost;
      reasons.push(`eval:${evalScore}(${evalBoost >= 0 ? '+' : ''}${evalBoost})`);
    }

    if (req.preferredModelId && (model.id === req.preferredModelId || model.canonicalId === req.preferredModelId)) {
      score += 35;
      reasons.push('preferred-id(+35)');
    }

    scored.push({
      model,
      entry: {
        modelId: model.id,
        modelName: model.name,
        providerId: model.providerId,
        adapterId: model.adapterId,
        score,
        reasons,
      },
    });
  }

  // If strict capabilities like reasoning narrowed out everything, relax ONLY non-vision/non-file preferences cleanly
  if (scored.length === 0 && mergedCaps.reasoning) {
    const relaxedCaps: RequiredModelCapabilities = {
      ...mergedCaps,
      reasoning: false,
    };
    for (const model of req.models) {
      if (excluded.has(model.id)) continue;
      if (model.availability === 'unavailable' || model.availability === 'unsupported') continue;
      const check = modelSatisfiesCapabilities(model, relaxedCaps);
      if (!check.ok) continue;
      const score = (AVAILABILITY_SCORES[model.availability] ?? 0) - 15;
      scored.push({
        model,
        entry: {
          modelId: model.id,
          modelName: model.name,
          providerId: model.providerId,
          adapterId: model.adapterId,
          score,
          reasons: ['relaxed-reasoning-fallback(-15)'],
        },
      });
    }
  }

  scored.sort((a, b) => b.entry.score - a.entry.score);

  if (scored.length === 0) {
    return {
      ok: false,
      fallbackChain: [],
      requestedPreferredId: req.preferredModelId,
      fallbackUsed: false,
      rationale: `Nenhum modelo elegível encontrado para o papel ${req.role} com as capacidades exigidas.`,
      scoredCandidates: [],
      error: `Nenhum modelo elegível atende aos requisitos do agente ${req.role}.`,
    };
  }

  const chosen = scored[0].model;
  const requestedFound = req.preferredModelId
    ? req.models.find((m) => m.id === req.preferredModelId || m.canonicalId === req.preferredModelId)
    : undefined;
  const isFallback = Boolean(req.preferredModelId && chosen.id !== req.preferredModelId);
  let fallbackReason: string | undefined;
  if (isFallback) {
    if (!requestedFound) {
      fallbackReason = `Modelo preferido "${req.preferredModelId}" ausente; selecionado "${chosen.name}".`;
    } else if (requestedFound.availability === 'unavailable' || requestedFound.availability === 'unsupported') {
      fallbackReason = `"${requestedFound.name}" indisponível (${requestedFound.availabilityReason}); alternado para "${chosen.name}".`;
    } else {
      const capCheck = modelSatisfiesCapabilities(requestedFound, mergedCaps);
      fallbackReason = capCheck.ok
        ? `"${requestedFound.name}" preterido por pontuação/latência para ${req.role}; usando "${chosen.name}".`
        : `"${requestedFound.name}" sem capacidade (${capCheck.missing.join(', ')}) para ${req.role}; alternado para "${chosen.name}".`;
    }
  }

  return {
    ok: true,
    selectedModel: chosen,
    fallbackChain: scored.slice(0, 4).map((s) => s.model),
    requestedPreferredId: req.preferredModelId,
    fallbackUsed: isFallback,
    fallbackReason,
    providerId: chosen.providerId,
    adapterId: chosen.adapterId,
    rationale: isFallback
      ? fallbackReason!
      : `Roteado para "${chosen.name}" (${scored[0].entry.reasons.join(', ')}) para ${req.role}.`,
    scoredCandidates: scored.slice(0, 5).map((s) => s.entry),
  };
}
