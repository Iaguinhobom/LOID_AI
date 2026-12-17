import type { BuiltinAiModelSpec } from './apisConfig';
import type { RegisteredAiModel } from './modelRegistry';
import type { OrchestrationStepSummary, SkillSpec } from '../src/types/chat';

export type TaskStrategy = 'direct' | 'tool-media' | 'web-forge' | 'game-forge' | 'multi-agent';

export type AgentRoleId =
  | 'PLANNER'
  | 'RESEARCHER'
  | 'ARCHITECT'
  | 'DEVELOPER'
  | 'DESIGNER'
  | 'VERIFIER'
  | 'SUPERVISOR';

export const SKILL_REGISTRY: SkillSpec[] = [
  {
    id: 'developer-react',
    name: 'Desenvolvedor React & TypeScript',
    description: 'Arquitetura modular React, hooks limpos, estado previsível e zero erros de tipo.',
    allowedTools: ['workspace_files', 'site_qa', 'code_review'],
    qualityCriteria: ['Tipagem TypeScript estrita', 'Acessibilidade semântica', 'Responsividade mobile'],
    instruction: 'Atue como Engenheiro React/TypeScript Sênior aplicando componentes enxutos, estado imutável e tratamento de erros.',
  },
  {
    id: 'document-analyst',
    name: 'Analista de Documentos',
    description: 'Extração estruturada, resumo executivo, comparação de cláusulas e recuperação contextual.',
    allowedTools: ['project_knowledge', 'ocr_vision', 'export_markdown'],
    qualityCriteria: ['Citação explícita das fontes', 'Zero invenção de fatos ausentes', 'Síntese objetiva'],
    instruction: 'Analise apenas os trechos recuperados com citação precisa da origem e destaque lacunas quando faltarem dados.',
  },
  {
    id: 'seo-specialist',
    name: 'Especialista SEO & Performance',
    description: 'Otimização Core Web Vitals, metadados OpenGraph, hierarquia semântica e structured data.',
    allowedTools: ['site_qa', 'sitemap_check', 'meta_audit'],
    qualityCriteria: ['Metadados completos', 'Único H1 semântico', 'Imagens otimizadas com alt'],
    instruction: 'Audite e corrija SEO técnico, LCP, contraste, hierarquia H1-H3 e OpenGraph sem sacrificar design.',
  },
  {
    id: 'ui-designer',
    name: 'Designer de Interfaces',
    description: 'Direção artística autoral, tipografia, espaçamento, contraste e experiência mobile.',
    allowedTools: ['site_qa', 'image_search', 'theme_tokens'],
    qualityCriteria: ['Identidade visual própria', 'Alvos táteis >= 44px', 'Zero overflow horizontal em 360px'],
    instruction: 'Projete layouts autorais adequados ao segmento, com hierarquia visual clara e fluidez em celular e desktop.',
  },
  {
    id: 'researcher',
    name: 'Pesquisador Técnico',
    description: 'Levantamento comparativo, verificação de fontes e análise de trade-offs técnicos.',
    allowedTools: ['api_catalog', 'project_knowledge'],
    qualityCriteria: ['Separação entre fato medido e hipótese', 'Trade-offs explícitos', 'Conclusão acionável'],
    instruction: 'Compare alternativas com rigor técnico, apontando prós, contras, custos e riscos reais.',
  },
  {
    id: 'game-engineer',
    name: 'Engenheiro de Jogos',
    description: 'Arquitetura modular Canvas/Three.js, loop com delta-time, colisão, áudio WebAudio e controles touch.',
    allowedTools: ['game_forge', 'workspace_files', 'zip_export'],
    qualityCriteria: ['Loop estável com pausa/reinício', 'Controles desktop e touch', 'DPR limitado e zero leak de RAF'],
    instruction: 'Construa jogos modulares jogáveis com progressão real, colisão precisa, feedback visual e controles responsivos.',
  },
];

export function validateSkillToolPermission(skillId: string, requestedTool: string): {
  allowed: boolean;
  skill?: SkillSpec;
  reason?: string;
} {
  const skill = SKILL_REGISTRY.find((s) => s.id === skillId);
  if (!skill) {
    return { allowed: false, reason: `Skill "${skillId}" não registrada.` };
  }
  if (!skill.allowedTools.includes(requestedTool)) {
    return {
      allowed: false,
      skill,
      reason: `A skill "${skill.name}" não tem permissão para usar a ferramenta "${requestedTool}".`,
    };
  }
  return { allowed: true, skill };
}

export function classifyRequestComplexity(params: {
  prompt: string;
  mode?: string;
  hasToolSkill?: boolean;
  preferWebsiteCodingChain?: boolean;
  preferGameCodingChain?: boolean;
}): { strategy: TaskStrategy; reason: string; agents: AgentRoleId[] } {
  const text = String(params.prompt || '').trim();
  const lower = text.toLowerCase();

  if (params.preferWebsiteCodingChain) {
    return {
      strategy: 'web-forge',
      reason: 'Construção e auditoria QA de site multi-arquivo.',
      agents: ['ARCHITECT', 'DESIGNER', 'DEVELOPER', 'VERIFIER'],
    };
  }

  if (params.preferGameCodingChain) {
    return {
      strategy: 'game-forge',
      reason: 'Engenharia modular de jogo com loop e controles.',
      agents: ['ARCHITECT', 'DEVELOPER', 'VERIFIER'],
    };
  }

  if (params.hasToolSkill) {
    return {
      strategy: 'tool-media',
      reason: 'Execução direta de ferramenta/mídia no backend.',
      agents: ['SUPERVISOR'],
    };
  }

  // Simple queries NEVER trigger multi-agent overhead!
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const isGreetingOrSimple =
    wordCount <= 12 &&
    !/\b(arquitetura|refator|plano completo|sistema completo|multi-?etapa|auditoria|compare|estrategia completa)\b/i.test(lower);

  if (isGreetingOrSimple) {
    return {
      strategy: 'direct',
      reason: 'Pergunta direta atendida em chamada única otimizada.',
      agents: ['SUPERVISOR'],
    };
  }

  const wantsMultiAgent =
    params.mode === 'deep' &&
    (wordCount >= 18 ||
      /\b(arquitetura|plano|refator|audite|comparativo|sistema|pipeline|roadmap|segurança|seguranca|especificação|especificacao)\b/i.test(
        lower
      ));

  if (wantsMultiAgent || /\b(use multi-?ia|multiagente|equipe de especialistas)\b/i.test(lower)) {
    return {
      strategy: 'multi-agent',
      reason: 'Tarefa complexa em modo Profundo/Multi-IA com revisão paralela limitada.',
      agents: ['PLANNER', 'ARCHITECT', 'VERIFIER', 'SUPERVISOR'],
    };
  }

  return {
    strategy: 'direct',
    reason: 'Execução direta com failover automático de provedores.',
    agents: ['SUPERVISOR'],
  };
}

export function selectVerifiedModelForRole(
  models: RegisteredAiModel[],
  role: AgentRoleId,
  options: { requireVision?: boolean } = {}
): RegisteredAiModel | undefined {
  const usable = models.filter(
    (m) =>
      m.availability !== 'unavailable' &&
      (!options.requireVision || m.supportsVision)
  );
  if (usable.length === 0) return models[0];

  const verified = usable.filter((m) => m.availability === 'verified');
  const pool = verified.length > 0 ? verified : usable;

  if (role === 'DEVELOPER' || role === 'ARCHITECT') {
    return (
      pool.find((m) => m.tier === 'code') ||
      pool.find((m) => m.id === 'gpt-5.4-mini') ||
      pool.find((m) => m.supportsReasoning) ||
      pool[0]
    );
  }
  if (role === 'VERIFIER' || role === 'PLANNER') {
    return (
      pool.find((m) => m.supportsReasoning && m.id !== 'qwen-coder') ||
      pool.find((m) => m.id === 'claude-haiku-5-5') ||
      pool[0]
    );
  }
  if (role === 'DESIGNER') {
    return (
      pool.find((m) => m.id === 'claude-haiku-5-5') ||
      pool.find((m) => m.id === 'gpt-5.4-mini') ||
      pool[0]
    );
  }
  return pool.find((m) => m.id === 'gpt-5.4-mini') || pool[0];
}

export interface AgentInvokeParams {
  spec: BuiltinAiModelSpec | RegisteredAiModel;
  role: AgentRoleId;
  roleLabel: string;
  prompt: string;
  systemInstruction: string;
  timeoutMs: number;
}

export async function runBoundedParallel<T, R>(
  items: T[],
  maxConcurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const limit = Math.max(1, Math.min(4, maxConcurrency));
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });

  await Promise.all(runners);
  return results;
}

export function buildOperationalStepSummary(params: {
  agent: AgentRoleId;
  roleLabel: string;
  modelName: string;
  status: 'completed' | 'skipped' | 'failed';
  durationMs: number;
  summary: string;
}): OrchestrationStepSummary {
  return {
    agent: params.agent,
    roleLabel: params.roleLabel,
    modelName: params.modelName,
    status: params.status,
    durationMs: Math.max(0, Math.round(params.durationMs)),
    summary: String(params.summary || '').slice(0, 220),
  };
}
