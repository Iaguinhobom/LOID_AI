import { classifyRequestComplexity } from '../intelligenceCore';
import type { DagPlan, DagTaskNode, FallbackPolicy } from './types';

export function validateDagAcyclic(nodes: DagTaskNode[]): { valid: boolean; error?: string } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const state = new Map<string, 'visiting' | 'visited'>();

  for (const node of nodes) {
    for (const dep of node.dependsOn) {
      if (!byId.has(dep)) {
        return { valid: false, error: `Nó "${node.id}" depende de "${dep}" inexistente.` };
      }
    }
  }

  const dfs = (id: string): boolean => {
    const s = state.get(id);
    if (s === 'visiting') return false;
    if (s === 'visited') return true;
    state.set(id, 'visiting');
    const node = byId.get(id)!;
    for (const dep of node.dependsOn) {
      if (!dfs(dep)) return false;
    }
    state.set(id, 'visited');
    return true;
  };

  for (const node of nodes) {
    if (!dfs(node.id)) {
      return { valid: false, error: `Ciclo detectado envolvendo o nó "${node.id}".` };
    }
  }
  return { valid: true };
}

export function buildExecutionDagPlan(params: {
  prompt: string;
  mode?: string;
  preferredModelId?: string;
  fallbackPolicy?: FallbackPolicy;
  hasToolSkill?: boolean;
  preferWebsiteCodingChain?: boolean;
  preferGameCodingChain?: boolean;
  hasImageAttachments?: boolean;
  hasFileAttachments?: boolean;
}): DagPlan {
  const planId = `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const policy: FallbackPolicy = params.fallbackPolicy ?? 'compatible';

  const classification = classifyRequestComplexity({
    prompt: params.prompt,
    mode: params.mode,
    hasToolSkill: params.hasToolSkill,
    preferWebsiteCodingChain: params.preferWebsiteCodingChain,
    preferGameCodingChain: params.preferGameCodingChain,
  });

  if (
    classification.strategy === 'direct' ||
    classification.strategy === 'tool-media'
  ) {
    return {
      planId,
      strategy: classification.strategy,
      reason: classification.reason,
      simpleFastPath: true,
      nodes: [
        {
          id: 'direct_reply',
          role: 'SUPERVISOR',
          title: 'Resposta Direta',
          prompt: params.prompt,
          dependsOn: [],
          requiredCapabilities: {
            files: Boolean(params.hasFileAttachments),
          },
          preferredModelId: params.preferredModelId,
          fallbackPolicy: policy,
          expectedOutputKind: 'text',
        },
      ],
    };
  }

  if (classification.strategy === 'web-forge') {
    return {
      planId,
      strategy: 'web-forge',
      reason: classification.reason,
      simpleFastPath: false,
      nodes: [
        {
          id: 'web_arch',
          role: 'ARCHITECT',
          title: 'Arquitetura & Brief Visual Web',
          prompt: `Defina rapidamente a estrutura de seções, hierarquia tipográfica, paleta e arquivos necessários para:\n${params.prompt.slice(0, 1800)}`,
          dependsOn: [],
          requiredCapabilities: { reasoning: true },
          preferredModelId: params.preferredModelId,
          fallbackPolicy: policy,
          expectedOutputKind: 'plan',
        },
        {
          id: 'web_dev',
          role: 'FRONTEND_DEVELOPER',
          title: 'Construção Multi-Arquivo Web',
          prompt: params.prompt,
          dependsOn: ['web_arch'],
          requiredCapabilities: { code: true, files: true },
          preferredModelId: params.preferredModelId,
          fallbackPolicy: policy,
          expectedOutputKind: 'code',
        },
        {
          id: 'web_qa',
          role: 'QA_ENGINEER',
          title: 'Auditoria de Responsividade & Contrato Web',
          prompt: `Audite rapidamente o HTML/CSS/JS gerado quanto a nicho, links quebrados e responsividade 360px. Responda APPROVED ou DEFECT: <curto>.`,
          dependsOn: ['web_dev'],
          requiredCapabilities: { reasoning: true },
          fallbackPolicy: 'compatible',
          expectedOutputKind: 'review',
        },
      ],
    };
  }

  if (classification.strategy === 'game-forge') {
    return {
      planId,
      strategy: 'game-forge',
      reason: classification.reason,
      simpleFastPath: false,
      nodes: [
        {
          id: 'game_arch',
          role: 'ARCHITECT',
          title: 'Especificação de Loop & Mecânicas',
          prompt: `Defina em 4 tópicos objetivos as entidades, colisão, pontuação e controles desktop+touch para:\n${params.prompt.slice(0, 1800)}`,
          dependsOn: [],
          requiredCapabilities: { reasoning: true },
          preferredModelId: params.preferredModelId,
          fallbackPolicy: policy,
          expectedOutputKind: 'plan',
        },
        {
          id: 'game_dev',
          role: 'GAME_ENGINEER',
          title: 'Engenharia Game Forge Modular',
          prompt: params.prompt,
          dependsOn: ['game_arch'],
          requiredCapabilities: { code: true, files: true },
          preferredModelId: params.preferredModelId,
          fallbackPolicy: policy,
          expectedOutputKind: 'code',
        },
        {
          id: 'game_qa',
          role: 'VERIFIER',
          title: 'Verificação de Jogabilidade & Loop',
          prompt: `Verifique rapidamente loop RAF, colisão, pausa/reinício e controles mobile. Responda APPROVED ou DEFECT: <curto>.`,
          dependsOn: ['game_dev'],
          requiredCapabilities: { reasoning: true },
          fallbackPolicy: 'compatible',
          expectedOutputKind: 'review',
        },
      ],
    };
  }

  // Multi-agent DAG with parallel specialist branches before final synthesis + verification
  const needsSecurity = /\b(seguran[çc]a|auth|oauth|criptografia|vault|ssrf|csrf|xss|token|sql)\b/i.test(
    params.prompt
  );

  const nodes: DagTaskNode[] = [
    {
      id: 'plan_node',
      role: 'PLANNER',
      title: 'Decomposição & Plano Técnico',
      prompt: `Elabore um plano técnico enxuto (máximo 5 tópicos objetivos) para responder com rigor ao pedido abaixo:\n\n${params.prompt.slice(0, 2200)}`,
      dependsOn: [],
      requiredCapabilities: { reasoning: true },
      fallbackPolicy: 'compatible',
      expectedOutputKind: 'plan',
    },
    {
      id: 'arch_node',
      role: 'ARCHITECT',
      title: 'Análise de Arquitetura & Trade-offs',
      prompt: `Com base no plano técnico, identifique contratos principais, limites de falha e decisões arquiteturais essenciais para:\n\n${params.prompt.slice(0, 2000)}`,
      dependsOn: ['plan_node'],
      requiredCapabilities: { reasoning: true },
      fallbackPolicy: 'compatible',
      expectedOutputKind: 'plan',
    },
  ];

  const synthesisDeps = ['plan_node', 'arch_node'];

  if (needsSecurity) {
    nodes.push({
      id: 'sec_node',
      role: 'SECURITY_REVIEWER',
      title: 'Auditoria de Segurança & Superfícies',
      prompt: `Liste até 4 controles críticos de segurança (SSRF, segredos, auth, validação) aplicáveis ao pedido:\n\n${params.prompt.slice(0, 1600)}`,
      dependsOn: ['plan_node'],
      requiredCapabilities: { reasoning: true },
      fallbackPolicy: 'compatible',
      expectedOutputKind: 'review',
    });
    synthesisDeps.push('sec_node');
  }

  nodes.push({
    id: 'synth_node',
    role: 'SUPERVISOR',
    title: 'Síntese Técnica Completa',
    prompt: params.prompt,
    dependsOn: synthesisDeps,
    requiredCapabilities: {
      files: Boolean(params.hasFileAttachments),
    },
    preferredModelId: params.preferredModelId,
    fallbackPolicy: policy,
    expectedOutputKind: 'text',
  });

  nodes.push({
    id: 'verify_node',
    role: 'VERIFIER',
    title: 'Revisão Cruzada de Consistência',
    prompt: `Verifique rapidamente a resposta sintetizada quanto à completude, coerência técnica e ausência de omissões para "${params.prompt.slice(0, 280)}". Responda APENAS "APPROVED" se consistente ou dê uma correção curta (máx. 2 frases).`,
    dependsOn: ['synth_node'],
    requiredCapabilities: { reasoning: true },
    fallbackPolicy: 'compatible',
    expectedOutputKind: 'review',
  });

  return {
    planId,
    strategy: 'multi-agent',
    reason: classification.reason,
    simpleFastPath: false,
    nodes,
  };
}
