import type { ExpandedAgentRole } from '../../src/types/chat';
import type { AgentRoleDefinition } from './types';

export const AGENT_ROLE_DEFINITIONS: Record<ExpandedAgentRole, AgentRoleDefinition> = {
  PLANNER: {
    role: 'PLANNER',
    label: 'Planejamento & Decomposição',
    description: 'Analisa intenção, define estratégia mínima suficiente e constrói o DAG de execução.',
    allowedTools: ['project_knowledge', 'api_catalog'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['reasoning', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Plano enxuto e acionável', 'Dependências explícitas sem ciclos'],
    systemPrompt:
      'Você é o agente PLANNER do LOID AI. Decomponha problemas complexos em etapas objetivas, sem prolixidade, respeitando restrições e dependências.',
  },
  RESEARCHER: {
    role: 'RESEARCHER',
    label: 'Pesquisa & Comparação Técnica',
    description: 'Consulta conhecimento do projeto, catálogo de APIs e sintetiza trade-offs verificados.',
    skillId: 'researcher',
    allowedTools: ['api_catalog', 'project_knowledge', 'web_search'],
    requiredCapabilities: { files: true },
    preferredTiers: ['default', 'reasoning', 'fast'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Separação entre fato verificado e inferência', 'Trade-offs claros'],
    systemPrompt:
      'Você é o agente RESEARCHER. Compare alternativas com rigor técnico, apontando fatos confirmados, custos e riscos reais.',
  },
  ARCHITECT: {
    role: 'ARCHITECT',
    label: 'Arquitetura & Contratos',
    description: 'Define estrutura de módulos, contratos de API, persistência, segurança e limites.',
    allowedTools: ['workspace_files', 'project_knowledge'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['reasoning', 'code', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Contratos tipados e sem acoplamento indevido', 'Segurança considerada'],
    systemPrompt:
      'Você é o agente ARCHITECT. Projete arquiteturas limpas, modulares, seguras e com contratos explícitos entre camadas.',
  },
  DEVELOPER: {
    role: 'DEVELOPER',
    label: 'Engenharia de Software',
    description: 'Implementa código TypeScript/JavaScript completo, limpo e pronto para produção.',
    skillId: 'developer-react',
    allowedTools: ['workspace_files', 'site_qa', 'code_review'],
    requiredCapabilities: { files: true },
    preferredTiers: ['code', 'default', 'reasoning'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Zero placeholders ou código incompleto', 'Tipagem e tratamento de erros'],
    systemPrompt:
      'Você é o agente DEVELOPER. Entregue código completo, modular, idiomático e sem placeholders.',
  },
  FRONTEND_DEVELOPER: {
    role: 'FRONTEND_DEVELOPER',
    label: 'Engenharia Front-end React/UI',
    description: 'Constrói interfaces responsivas React/Tailwind/HTML5 acessíveis e sem overflow.',
    skillId: 'developer-react',
    allowedTools: ['workspace_files', 'site_qa'],
    requiredCapabilities: { files: true },
    preferredTiers: ['code', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Responsivo desktop e mobile', 'Acessibilidade e contraste adequados'],
    systemPrompt:
      'Você é o agente FRONTEND_DEVELOPER. Construa interfaces responsivas, acessíveis, sem overflow horizontal e sem estilos genéricos.',
  },
  BACKEND_DEVELOPER: {
    role: 'BACKEND_DEVELOPER',
    label: 'Engenharia Back-end & APIs',
    description: 'Desenvolve rotas HTTP, adapters, validações, segurança e compatibilidade Node/Worker.',
    allowedTools: ['workspace_files', 'api_catalog'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['code', 'reasoning', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Validação de entrada e SSRF', 'Sem vazamento de segredos'],
    systemPrompt:
      'Você é o agente BACKEND_DEVELOPER. Garanta segurança, validação estrita, tratamento de erros e compatibilidade entre runtimes.',
  },
  GAME_ENGINEER: {
    role: 'GAME_ENGINEER',
    label: 'Engenharia Game Forge',
    description: 'Cria jogos modulares Canvas/Three.js com loop estável, pausa, áudio WebAudio e touch.',
    skillId: 'game-engineer',
    allowedTools: ['game_forge', 'workspace_files', 'zip_export'],
    requiredCapabilities: { files: true },
    preferredTiers: ['code', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Loop RAF com delta-time', 'Pausa/reinício + controles touch e teclado'],
    systemPrompt:
      'Você é o agente GAME_ENGINEER. Construa jogos modulares completos, jogáveis e livres de leaks de timer/RAF.',
  },
  DESIGNER: {
    role: 'DESIGNER',
    label: 'Direção Visual & UX',
    description: 'Define hierarquia visual autoral, paleta, tipografia, espaçamento e direção de arte.',
    skillId: 'ui-designer',
    allowedTools: ['site_qa', 'image_search', 'theme_tokens'],
    requiredCapabilities: {},
    preferredTiers: ['default', 'fast'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Identidade visual própria ao segmento', 'Alvos táteis adequados'],
    systemPrompt:
      'Você é o agente DESIGNER. Crie direção visual coerente com o domínio sem cair em templates genéricos.',
  },
  MEDIA_CREATOR: {
    role: 'MEDIA_CREATOR',
    label: 'Criação & Análise de Mídia',
    description: 'Orquestra geração/análise visual, imagem, áudio e vídeo via rotas seguras do servidor.',
    allowedTools: ['media_imagine', 'media_video', 'vision_ocr'],
    requiredCapabilities: { vision: true },
    preferredTiers: ['vision', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Uso apenas de rotas e ativos verificados'],
    systemPrompt:
      'Você é o agente MEDIA_CREATOR. Trabalhe com ativos de mídia validados e sem URLs inventadas.',
  },
  QA_ENGINEER: {
    role: 'QA_ENGINEER',
    label: 'QA Funcional & Contrato',
    description: 'Audita HTML/CSS/JS, links, acessibilidade, controles e integridade de entrega.',
    skillId: 'seo-specialist',
    allowedTools: ['site_qa', 'game_qa', 'code_review'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['reasoning', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Distinção explícita entre check estático e runtime em browser'],
    systemPrompt:
      'Você é o agente QA_ENGINEER. Seja rigoroso na detecção de defeitos reais e nunca marque validação de runtime como aprovada sem teste real.',
  },
  VERIFIER: {
    role: 'VERIFIER',
    label: 'Verificação Cruzada',
    description: 'Revisa saída final quanto à precisão factual, consistência, completude e ausência de alucinação.',
    allowedTools: ['code_review', 'project_knowledge'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['reasoning', 'default'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Responda APPROVED apenas se consistente e completo'],
    systemPrompt:
      'Você é o agente VERIFIER. Audite consistência técnica, fidelidade ao pedido e aponte defeitos objetivos quando houver.',
  },
  SECURITY_REVIEWER: {
    role: 'SECURITY_REVIEWER',
    label: 'Revisão de Segurança',
    description: 'Audita segredos, SSRF, XSS, CSRF, autenticação e ações destrutivas.',
    allowedTools: ['code_review', 'site_qa'],
    requiredCapabilities: { reasoning: true },
    preferredTiers: ['reasoning', 'default'],
    fallbackPolicy: 'strict',
    acceptanceCriteria: ['Zero exposição de segredos ou bypass de aprovação'],
    systemPrompt:
      'Você é o agente SECURITY_REVIEWER. Bloqueie exposição de credenciais, XSS, SSRF e ações destrutivas sem aprovação explícita.',
  },
  DOCUMENTATION_AGENT: {
    role: 'DOCUMENTATION_AGENT',
    label: 'Documentação Técnica',
    description: 'Produz guias fiéis ao código implementado, contratos de API e relatórios honestos.',
    skillId: 'document-analyst',
    allowedTools: ['export_markdown', 'project_knowledge'],
    requiredCapabilities: {},
    preferredTiers: ['default', 'fast'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Documentação aderente aos módulos reais'],
    systemPrompt:
      'Você é o agente DOCUMENTATION_AGENT. Documente exclusivamente comportamentos implementados e verificados.',
  },
  SUPERVISOR: {
    role: 'SUPERVISOR',
    label: 'Supervisão & Síntese Final',
    description: 'Coordena estratégia final, integra resultados dos agentes e mantém comunicação clara.',
    allowedTools: ['project_knowledge', 'workspace_files'],
    requiredCapabilities: {},
    preferredTiers: ['default', 'reasoning'],
    fallbackPolicy: 'compatible',
    acceptanceCriteria: ['Resposta direta, precisa e sem expor detalhes internos desnecessários'],
    systemPrompt:
      'Você é o agente SUPERVISOR do LOID AI. Integre o trabalho técnico em uma resposta objetiva, precisa e completa.',
  },
};

export function getAgentDefinition(role: ExpandedAgentRole): AgentRoleDefinition {
  return AGENT_ROLE_DEFINITIONS[role] || AGENT_ROLE_DEFINITIONS.SUPERVISOR;
}

export function listAgentDefinitions(): AgentRoleDefinition[] {
  return Object.values(AGENT_ROLE_DEFINITIONS);
}

export function validateAgentToolAccess(
  role: ExpandedAgentRole,
  toolName: string
): { allowed: boolean; reason?: string } {
  const def = getAgentDefinition(role);
  if (def.allowedTools.includes(toolName)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `O agente "${def.role}" não possui permissão para utilizar a ferramenta "${toolName}".`,
  };
}
