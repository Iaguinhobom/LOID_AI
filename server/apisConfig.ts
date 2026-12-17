import { OBITOTECH_CATALOG_ITEMS } from './obitotechCatalog';
import { OMEGATECH_CATALOG_ITEMS, type UnifiedCatalogItem } from './omegatechCatalog';

/**
 * ARQUIVO ÚNICO DE APIs INTEGRADAS DO LOID AI (Servidor Node)
 * ---------------------------------------------------------
 * Centraliza TODAS as APIs públicas sem chave:
 * - ObitoTech APIs (132 rotas: Duck.ai GPT-5.4/GPT-6/Claude/Mistral/Gemma/Llama, Groq Qwen/GPT-OSS, Imagine, Whisper, TTS, YT MP3)
 * - OmegaTech APIs (465 rotas: GPT-4o-mini Vision, Qwen3-80B, DeepSeek, Uploader CDN, CapCut TTS Masculino, Veo3/Wan/Qwen Vídeo, Buscas e Tools)
 */

export const OBITOTECH_BASE_URL = 'https://obitotechapis.devs.surf';
export const OMEGATECH_BASE_URL = 'https://api.omegatech.app';

export type LoidModeId = 'balanced' | 'deep' | 'fast';

export interface LoidModeSpec {
  id: LoidModeId;
  label: string;
  description: string;
  promptHint: string;
}

export const LOID_MODES: LoidModeSpec[] = [
  {
    id: 'fast',
    label: 'Rápido',
    description: 'Respostas diretas, objetivas e instantâneas para o dia a dia.',
    promptHint:
      'Atue no modo RÁPIDO: responda de forma direta, concisa e imediata, indo direto ao ponto essencial.',
  },
  {
    id: 'balanced',
    label: 'Equilibrado',
    description: 'Equilíbrio ideal entre clareza, profundidade técnica e agilidade.',
    promptHint:
      'Atue no modo EQUILIBRADO: entregue respostas completas, bem estruturadas, claras e práticas, sem enrolação.',
  },
  {
    id: 'deep',
    label: 'Profundo',
    description: 'Raciocínio passo a passo, análise crítica, arquitetura e detalhes completos.',
    promptHint:
      'Atue no modo PROFUNDO: analise o problema passo a passo, considere casos extremos, arquitetura, segurança e entregue explicações e códigos completos em alta profundidade.',
  },
];

export type BuiltinModelKind =
  | 'duck-openai'
  | 'get-prompt'
  | 'warmgpt-session'
  | 'omega-vision'
  | 'omega-chat'
  | 'omega-action-session'
  | 'omega-agents'
  | 'omega-aitool'
  | 'omega-manus'
  | 'omega-media-async'
  | 'imagine'
  | 'video';

export type ModelEntityKindSpec =
  | 'model'
  | 'variant'
  | 'alias'
  | 'aggregator'
  | 'agent-service'
  | 'media-tool';

export type CapabilityEvidenceSpec = 'measured' | 'catalog-declared' | 'inferred';

export interface BuiltinAiModelSpec {
  id: string;
  canonicalId?: string;
  name: string;
  model: string;
  providerLabel: string;
  providerId?: string;
  adapterId?: string;
  entityKind?: ModelEntityKindSpec;
  variantOf?: string;
  aliasOf?: string;
  origin?: 'core' | 'neural';
  badge: string;
  description: string;
  kind: BuiltinModelKind;
  endpoint: string;
  queryParam?: string;
  systemParam?: string;
  extraParams?: Record<string, string>;
  preferFallbackFirst?: boolean;
  fallbackGetEndpoint?: string;
  fallbackQueryParam?: string;
  supportsVision: boolean;
  supportsFileReading: boolean;
  supportsReasoning?: boolean;
  supportsSessionMemory?: boolean;
  supportsStructuredOutput?: boolean;
  supportsStreaming?: boolean;
  supportsTools?: boolean;
  maxContextChars?: number;
  capabilityEvidence?: CapabilityEvidenceSpec;
  tier?: 'default' | 'fast' | 'reasoning' | 'code' | 'vision' | 'session' | 'private';
}

export const MODEL_ALIAS_TARGETS: Record<string, string> = {
  'loid-balanced': 'omega-gpt-4o-mini',
  'pollinations-gpt': 'omega-gpt-4o-mini',
  'loid-deep': 'omega-deepseek',
  'loid-fast': 'qwen3.8-27b',
  'obitotech-claude': 'omega-claude',
  imagine: 'nano-banana',
};

export const BUILTIN_AI_MODELS: BuiltinAiModelSpec[] = [
  {
    id: 'omega-gpt-4o-mini',
    canonicalId: 'omegatech-core:gpt-4o-mini',
    name: 'GPT-4o Mini Vision',
    model: 'gpt-4o-mini',
    providerLabel: 'LOID · Core Vision',
    providerId: 'omegatech-core',
    adapterId: 'omega-vision',
    entityKind: 'model',
    origin: 'core',
    badge: 'Visão Core',
    description: 'Leitura visual real de imagens, objetos, símbolos e letras, além de respostas rápidas.',
    kind: 'omega-vision',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Gpt-4-mini`,
    queryParam: 'message',
    supportsVision: true,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'vision',
  },
  {
    id: 'omega-deepseek',
    canonicalId: 'omegatech-core:deepseek-v3.2',
    name: 'DeepSeek V3.2',
    model: 'deepseek-v3.2',
    providerLabel: 'LOID · Core DeepSeek',
    providerId: 'omegatech-core',
    adapterId: 'omega-chat',
    entityKind: 'model',
    origin: 'core',
    badge: 'Código & Lógica',
    description: 'Excelente para programação, criação/edição de arquivos e raciocínio analítico.',
    kind: 'omega-chat',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Deepseek?model=v32`,
    queryParam: 'message',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'omega-claude',
    canonicalId: 'omegatech-core:claude-haiku',
    name: 'Claude Haiku (Core)',
    model: 'claude',
    providerLabel: 'LOID · Core Neural',
    providerId: 'omegatech-core',
    adapterId: 'omega-chat',
    entityKind: 'model',
    origin: 'core',
    badge: 'Claude Core',
    description: 'Escrita natural, refatoração elegante e excelente compreensão de contexto.',
    kind: 'omega-chat',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Qwen-Claude-Haiku?model=claude`,
    queryParam: 'message',
    systemParam: 'systemPrompt',
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'default',
  },
  {
    id: 'omega-qwen3-80b',
    canonicalId: 'omegatech-core:qwen3-80b',
    name: 'Qwen3 80B',
    model: 'qwen',
    providerLabel: 'LOID · Core',
    providerId: 'omegatech-core',
    adapterId: 'omega-chat',
    entityKind: 'model',
    origin: 'core',
    badge: '80B',
    description: 'Modelo Qwen3 de alta capacidade com excelente fluência em português.',
    kind: 'omega-chat',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Qwen-Claude-Haiku?model=qwen`,
    queryParam: 'message',
    systemParam: 'systemPrompt',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'omega-qwen3-coder',
    canonicalId: 'omegatech-core:qwen3-coder',
    name: 'Qwen3 Coder (Core)',
    model: 'qwen3-coder',
    providerLabel: 'LOID · Core Coder',
    providerId: 'omegatech-core',
    adapterId: 'omega-chat',
    entityKind: 'model',
    origin: 'core',
    badge: 'Jogos & Code',
    description: 'Motor especializado em jogos 2D/3D/Pixel Art, Three.js, Canvas e aplicações web completas.',
    kind: 'omega-chat',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Qwen3-coder?action=chat`,
    queryParam: 'message',
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'code',
  },
  {
    id: 'omega-gemini2',
    canonicalId: 'omegatech-core:gemini-2.0',
    name: 'Gemini 2.0 (Core)',
    model: 'gemini-2.0',
    providerLabel: 'LOID · Core Gemini',
    providerId: 'omegatech-core',
    adapterId: 'omega-chat',
    entityKind: 'model',
    origin: 'core',
    badge: 'Gemini Core',
    description: 'Modelo ágil para raciocínio multimodal, criatividade e engenharia rápida.',
    kind: 'omega-chat',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/Gemini2?action=chat`,
    queryParam: 'message',
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'fast',
  },
  {
    id: 'gpt-5.4-mini',
    canonicalId: 'obitotech-neural:gpt-5.4-mini',
    name: 'GPT-5.4 Mini',
    model: 'gpt-5.4-mini',
    providerLabel: 'LOID · Neural GPT',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Padrão Ativo',
    description: 'Motor ativo e estável para conversas gerais, arquitetura e código completo.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    fallbackGetEndpoint: `${OBITOTECH_BASE_URL}/ai/gpt`,
    fallbackQueryParam: 'prompt',
    preferFallbackFirst: true,
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'default',
  },
  {
    id: 'claude-haiku-5-5',
    canonicalId: 'obitotech-neural:claude-haiku-4.5',
    name: 'Claude Haiku 4.5',
    model: 'claude-haiku-5-5',
    providerLabel: 'LOID · Neural Claude',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Claude 4.5',
    description: 'Escrita natural, alta coerência em português e código limpo direto pela rota Claude.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    fallbackGetEndpoint: `${OBITOTECH_BASE_URL}/ai/claude`,
    fallbackQueryParam: 'prompt',
    preferFallbackFirst: true,
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'default',
  },
  {
    id: 'qwen3.8-27b',
    canonicalId: 'obitotech-neural:qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    model: 'qwen/qwen3.8-27b',
    providerLabel: 'LOID · Neural Turbo',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Ultra Rápido',
    description: 'Respostas instantâneas com ótima fluência em português e código.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/qwen`,
    queryParam: 'q',
    systemParam: 'system',
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'fast',
  },
  {
    id: 'qwen-coder',
    canonicalId: 'obitotech-neural:qwen-coder',
    name: 'Qwen Coder (Neural)',
    model: 'qwen-coder',
    providerLabel: 'LOID · Neural Coder',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Código & Jogos',
    description: 'Variante focada em programação, TypeScript, jogos HTML5 e scripts técnicos.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/openai`,
    queryParam: 'prompt',
    extraParams: { model: 'qwen-coder' },
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'code',
  },
  {
    id: 'gpt-oss-120b',
    canonicalId: 'obitotech-neural:gpt-oss-120b',
    name: 'GPT-OSS 120B',
    model: 'openai/gpt-oss-120b',
    providerLabel: 'LOID · Neural Groq',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: '120B',
    description: 'Modelo aberto de 120B parâmetros de baixa latência para tarefas exigentes.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/groq/gpt-oss-120b`,
    queryParam: 'q',
    systemParam: 'system',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'gpt-oss-20b',
    canonicalId: 'obitotech-neural:gpt-oss-20b',
    name: 'GPT-OSS 20B',
    model: 'openai/gpt-oss-20b',
    providerLabel: 'LOID · Neural Groq',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Leve & Veloz',
    description: 'Modelo ágil de 20B parâmetros com resposta sub-segundo.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/groq`,
    queryParam: 'q',
    systemParam: 'system',
    supportsVision: false,
    supportsFileReading: true,
    supportsStructuredOutput: false,
    capabilityEvidence: 'catalog-declared',
    tier: 'fast',
  },
  {
    id: 'compound',
    canonicalId: 'obitotech-neural:compound-120b',
    name: 'Compound 120B',
    model: 'compound-120b',
    providerLabel: 'LOID · Neural Pesquisa',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'aggregator',
    origin: 'neural',
    badge: 'Agregador',
    description: 'Rota Compound alimentada por múltiplos motores para respostas completas.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/compound`,
    queryParam: 'q',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsTools: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'ai-chat-unified',
    canonicalId: 'obitotech-neural:ai-chat-unified',
    name: 'LOID Unified Chat',
    model: 'gpt-5.4-mini',
    providerLabel: 'LOID · Neural Multi',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'aggregator',
    origin: 'neural',
    badge: 'Multi-Pool',
    description: 'Roteamento multi-pool com balanceamento automático entre provedores GPT ativos.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/chat`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'default',
  },
  {
    id: 'warmgpt-normal',
    canonicalId: 'obitotech-neural:warmgpt',
    name: 'WarmGPT (Memória)',
    model: 'warmgpt-normal',
    providerLabel: 'LOID · Sessão Contínua',
    providerId: 'obitotech-neural',
    adapterId: 'warmgpt-session',
    entityKind: 'variant',
    variantOf: 'obitotech-neural:warmgpt',
    origin: 'neural',
    badge: 'Sessão',
    description: 'Conversação com memória contínua automática por chat e estilo equilibrado.',
    kind: 'warmgpt-session',
    endpoint: `${OBITOTECH_BASE_URL}/ai/warmgpt`,
    queryParam: 'prompt',
    extraParams: { persona: 'normal' },
    supportsVision: false,
    supportsFileReading: true,
    supportsSessionMemory: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'session',
  },
  {
    id: 'warmgpt-concise',
    canonicalId: 'obitotech-neural:warmgpt',
    name: 'WarmGPT Conciso',
    model: 'warmgpt-concise',
    providerLabel: 'LOID · Sessão Contínua',
    providerId: 'obitotech-neural',
    adapterId: 'warmgpt-session',
    entityKind: 'variant',
    variantOf: 'obitotech-neural:warmgpt',
    origin: 'neural',
    badge: 'Sessão Direta',
    description: 'Memória de sessão automática com respostas objetivas e diretas ao ponto.',
    kind: 'warmgpt-session',
    endpoint: `${OBITOTECH_BASE_URL}/ai/warmgpt`,
    queryParam: 'prompt',
    extraParams: { persona: 'concise' },
    supportsVision: false,
    supportsFileReading: true,
    supportsSessionMemory: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'session',
  },
  {
    id: 'warmgpt-detailed',
    canonicalId: 'obitotech-neural:warmgpt',
    name: 'WarmGPT Detalhado',
    model: 'warmgpt-detailed',
    providerLabel: 'LOID · Sessão Contínua',
    providerId: 'obitotech-neural',
    adapterId: 'warmgpt-session',
    entityKind: 'variant',
    variantOf: 'obitotech-neural:warmgpt',
    origin: 'neural',
    badge: 'Profundo',
    description: 'Memória de sessão contínua com explicações aprofundadas passo a passo.',
    kind: 'warmgpt-session',
    endpoint: `${OBITOTECH_BASE_URL}/ai/warmgpt`,
    queryParam: 'prompt',
    extraParams: { persona: 'detailed' },
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsSessionMemory: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'session',
  },
  {
    id: 'warmgpt-creative',
    canonicalId: 'obitotech-neural:warmgpt',
    name: 'WarmGPT Criativo',
    model: 'warmgpt-creative',
    providerLabel: 'LOID · Sessão Contínua',
    providerId: 'obitotech-neural',
    adapterId: 'warmgpt-session',
    entityKind: 'variant',
    variantOf: 'obitotech-neural:warmgpt',
    origin: 'neural',
    badge: 'Criativo',
    description: 'Memória de sessão contínua com criatividade elevada para roteiros, ideias e UI.',
    kind: 'warmgpt-session',
    endpoint: `${OBITOTECH_BASE_URL}/ai/warmgpt`,
    queryParam: 'prompt',
    extraParams: { persona: 'creative' },
    supportsVision: false,
    supportsFileReading: true,
    supportsSessionMemory: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'session',
  },
  {
    id: 'gpt-6-luna',
    canonicalId: 'obitotech-neural:gpt-6-luna',
    name: 'GPT-6 Luna (o3)',
    model: 'gpt-6-luna',
    providerLabel: 'LOID · Raciocínio',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Raciocínio',
    description: 'Modelo de raciocínio lógico, arquitetura e matemática complexa.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    fallbackGetEndpoint: `${OBITOTECH_BASE_URL}/ai/o3`,
    fallbackQueryParam: 'prompt',
    preferFallbackFirst: true,
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    supportsStructuredOutput: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'tinfoil/gpt-oss-120b',
    canonicalId: 'obitotech-neural:tinfoil-gpt-oss-120b',
    name: 'Llama / Tinfoil 120B',
    model: 'tinfoil/gpt-oss-120b',
    providerLabel: 'LOID · Privado',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Privado',
    description: 'Execução via Tinfoil 120B para conversas gerais e raciocínio aberto.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    fallbackGetEndpoint: `${OBITOTECH_BASE_URL}/ai/llama`,
    fallbackQueryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'private',
  },
  {
    id: 'mistral-small-2603',
    canonicalId: 'obitotech-neural:mistral-small-2603',
    name: 'Mistral Small',
    model: 'mistral-small-2603',
    providerLabel: 'LOID · Neural',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Mistral',
    description: 'Modelo europeu direto, ótimo para instruções objetivas e código limpo.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    fallbackGetEndpoint: `${OBITOTECH_BASE_URL}/ai/openai`,
    fallbackQueryParam: 'prompt',
    extraParams: { model: 'mistral' },
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'fast',
  },
  {
    id: 'tinfoil/gemma4-31b',
    canonicalId: 'obitotech-neural:tinfoil-gemma4-31b',
    name: 'Gemma 4 31B',
    model: 'tinfoil/gemma4-31b',
    providerLabel: 'LOID · Privado',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    origin: 'neural',
    badge: '31B',
    description: 'Gemma 4 31B rodando sem chave com foco em privacidade.',
    kind: 'duck-openai',
    endpoint: `${OBITOTECH_BASE_URL}/v1/duck/chat/completions`,
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'private',
  },
  {
    id: 'obi-gemini',
    canonicalId: 'obitotech-neural:gemini',
    name: 'Gemini (Neural)',
    model: 'gemini',
    providerLabel: 'LOID · Neural',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Gemini',
    description: 'Rota direta Google Gemini no catálogo Neural.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/gemini`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'fast',
  },
  {
    id: 'obi-deepseek',
    canonicalId: 'obitotech-neural:deepseek',
    name: 'DeepSeek (Neural)',
    model: 'deepseek',
    providerLabel: 'LOID · Neural',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'DeepSeek',
    description: 'Rota direta DeepSeek no catálogo Neural.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/deepseek`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'reasoning',
  },
  {
    id: 'obi-copilot',
    canonicalId: 'obitotech-neural:copilot',
    name: 'Copilot (Neural)',
    model: 'copilot',
    providerLabel: 'LOID · Neural',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    origin: 'neural',
    badge: 'Copilot',
    description: 'Rota Microsoft Copilot / Bing AI no catálogo Neural.',
    kind: 'get-prompt',
    endpoint: `${OBITOTECH_BASE_URL}/ai/copilot`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: true,
    capabilityEvidence: 'catalog-declared',
    tier: 'default',
  },
  {
    id: 'nano-banana',
    canonicalId: 'omegatech-media:nano-banana-pro',
    name: 'Nano Banana (Imagem)',
    model: 'nano_banana_pro',
    providerLabel: 'LOID · Nano Banana',
    providerId: 'omegatech-media',
    adapterId: 'omega-media-async',
    entityKind: 'media-tool',
    origin: 'core',
    badge: 'Imagem IA',
    description: 'Geração de imagens em alta definição com Nano Banana.',
    kind: 'imagine',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/nano-banana-pro`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: false,
    capabilityEvidence: 'catalog-declared',
  },
  {
    id: 'veo3-video',
    canonicalId: 'omegatech-media:veo3',
    name: 'Veo (Vídeo IA)',
    model: 'veo3',
    providerLabel: 'LOID · Veo',
    providerId: 'omegatech-media',
    adapterId: 'omega-media-async',
    entityKind: 'media-tool',
    origin: 'core',
    badge: 'Vídeo IA',
    description: 'Gera vídeos MP4 com IA via Veo Cinema a partir da sua descrição.',
    kind: 'video',
    endpoint: `${OMEGATECH_BASE_URL}/api/ai/veo3`,
    queryParam: 'prompt',
    supportsVision: false,
    supportsFileReading: false,
    capabilityEvidence: 'catalog-declared',
  },
];

export interface LoidVoiceOption {
  id: string;
  label: string;
  description: string;
  provider: 'omegatech-tts2' | 'obitotech-tts';
  upstreamVoice: string;
  gender: 'male' | 'female' | 'neutral';
}

export const LOID_VOICES: LoidVoiceOption[] = [
  {
    id: 'confident-male',
    label: 'LOID Masculino (Firme)',
    description: 'Voz masculina padrão, confiante e clara (LOID Neural)',
    provider: 'omegatech-tts2',
    upstreamVoice: 'CONFIDENT MALE',
    gender: 'male',
  },
  {
    id: 'serious-male',
    label: 'LOID Masculino (Sério)',
    description: 'Tom masculino mais profundo e direto (LOID Neural)',
    provider: 'omegatech-tts2',
    upstreamVoice: 'SERIOUS MALE',
    gender: 'male',
  },
  {
    id: 'normal-male',
    label: 'LOID Masculino (Natural)',
    description: 'Voz masculina equilibrada para conversas longas',
    provider: 'omegatech-tts2',
    upstreamVoice: 'NORMAL MALE',
    gender: 'male',
  },
  {
    id: 'daniel',
    label: 'Daniel (Masculino)',
    description: 'Voz masculina firme e natural (LOID Orpheus)',
    provider: 'obitotech-tts',
    upstreamVoice: 'daniel',
    gender: 'male',
  },
  {
    id: 'troy',
    label: 'Troy (Masculino Grave)',
    description: 'Timbre grave, calmo e assertivo (LOID Orpheus)',
    provider: 'obitotech-tts',
    upstreamVoice: 'troy',
    gender: 'male',
  },
  {
    id: 'austin',
    label: 'Austin (Masculino Ágil)',
    description: 'Ritmo ágil e conversacional (LOID Orpheus)',
    provider: 'obitotech-tts',
    upstreamVoice: 'austin',
    gender: 'male',
  },
  {
    id: 'pt',
    label: 'Brasil Clássico (PT)',
    description: 'Voz clássica em português brasileiro (LOID Core)',
    provider: 'obitotech-tts',
    upstreamVoice: 'pt',
    gender: 'neutral',
  },
];

export interface BuiltinVoiceConfig {
  enabled: boolean;
  providerName: string;
  sttEndpoint: string;
  sttModel: string;
  ttsEndpoint: string;
  omegaTts2Endpoint: string;
  voicesEndpoint: string;
  defaultVoice: string;
}

export const BUILTIN_VOICE_CONFIG: BuiltinVoiceConfig = {
  enabled: true,
  providerName: 'LOID Voz Masculina',
  sttEndpoint: `${OBITOTECH_BASE_URL}/ai/whisper`,
  sttModel: 'whisper-large-v3-turbo',
  ttsEndpoint: `${OBITOTECH_BASE_URL}/ai/tts`,
  omegaTts2Endpoint: `${OMEGATECH_BASE_URL}/api/ai/text-to-speech2`,
  voicesEndpoint: `${OBITOTECH_BASE_URL}/ai/tts/voices`,
  defaultVoice: 'confident-male',
};

export const UNIFIED_CATEGORY_LABELS: Record<string, string> = {
  ai: 'IA & Geração',
  voice: 'Voz & Áudio',
  search: 'Buscas & Web',
  youtube: 'YouTube & Música',
  downloader: 'Downloaders',
  download: 'Download & Mídia',
  tools: 'Ferramentas',
  information: 'Clima & Info',
  textpro: 'Texto Estilizado',
  ephoto: 'Efeitos Ephoto 360',
  maker: 'Artes & Makers',
  movie: 'Filmes & Séries',
  stalker: 'Perfis & Redes',
  stalk: 'Perfis & OSINT',
  anime: 'Anime & Arte',
  sports: 'Esportes',
  fun: 'Diversão',
  religion: 'Bíblia & Alcorão',
  random: 'Memes & Citações',
  security: 'Segurança',
  novel: 'Histórias & Novels',
  system: 'Sistema',
};

export const OBITOTECH_CATEGORY_LABELS = UNIFIED_CATEGORY_LABELS;

export const UNIFIED_CATALOG_ITEMS: UnifiedCatalogItem[] = [
  ...OBITOTECH_CATALOG_ITEMS.map((item) => ({
    ...item,
    source: 'obitotech' as const,
  })),
  ...OMEGATECH_CATALOG_ITEMS.map((item) => ({
    ...item,
    source: 'omegatech' as const,
  })),
];

export interface PublicCatalogEndpoint {
  cat: string;
  name: string;
  path: string;
  method: string;
  desc: string;
  params: Array<{
    n: string;
    t: string;
    r: boolean;
    d: string;
    e?: string[];
    h: string;
  }>;
  source: 'core' | 'neural';
}

function scrubVendorText(text: string): string {
  return text
    .replace(/https?:\/\/[^\s"'`]*?(?:omega|obito|dixonomega|devs\.surf)[^\s"'`]*/gi, 'https://loid.ai')
    .replace(/\b(?:omegatech|obitotech)\s*(?:api|neural|core)?\b/gi, 'LOID API')
    .replace(/\((?:omega|obito)[^)]*\)/gi, '(LOID)')
    .replace(/(?:omega|obito)[a-z0-9_-]*/gi, 'loid')
    .replace(/via\s+LOID API/gi, 'via LOID Core');
}

export function sanitizePublicCatalogEndpoint(item: UnifiedCatalogItem): PublicCatalogEndpoint {
  return {
    cat: item.cat,
    name: scrubVendorText(item.name),
    path: item.path,
    method: item.method,
    desc: scrubVendorText(item.desc),
    params: (item.params || []).map((p) => ({
      ...p,
      h: scrubVendorText(p.h || ''),
    })),
    source: item.source === 'omegatech' ? 'core' : 'neural',
  };
}

export { OBITOTECH_CATALOG_ITEMS, OMEGATECH_CATALOG_ITEMS };
