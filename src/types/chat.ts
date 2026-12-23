export type LoidModeId = 'balanced' | 'deep' | 'fast';

export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data: prefix
  previewUrl: string; // data:<mimeType>;base64,<data>
  width?: number;
  height?: number;
  sizeBytes?: number;
  visualSummary?: string;
  ocrText?: string;
  ocrStatus?: 'reading' | 'done' | 'empty';
}

export interface ChatFileAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
  kind: 'text' | 'pdf' | 'audio' | 'other';
  status?: 'reading' | 'done' | 'error';
}

export interface WorkspaceFile {
  id: string;
  name: string;
  language: string;
  content: string;
  updatedAt: number;
  source?: 'user' | 'loid';
}

export type ExpandedAgentRole =
  | 'PLANNER'
  | 'RESEARCHER'
  | 'ARCHITECT'
  | 'DEVELOPER'
  | 'FRONTEND_DEVELOPER'
  | 'BACKEND_DEVELOPER'
  | 'GAME_ENGINEER'
  | 'DESIGNER'
  | 'MEDIA_CREATOR'
  | 'QA_ENGINEER'
  | 'VERIFIER'
  | 'SECURITY_REVIEWER'
  | 'DOCUMENTATION_AGENT'
  | 'SUPERVISOR';

export interface OrchestrationStepSummary {
  agent: ExpandedAgentRole;
  roleLabel: string;
  modelName: string;
  usedModelId?: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  status: 'completed' | 'skipped' | 'failed';
  durationMs: number;
  summary: string;
}

export interface KnowledgeCitation {
  docId: string;
  title: string;
  docTitle?: string;
  chunkIndex?: number;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: ChatImageAttachment[];
  files?: ChatFileAttachment[];
  createdAt: number;
  isError?: boolean;
  modelName?: string;
  requestedModelName?: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  providerId?: string;
  adapterId?: string;
  mode?: LoidModeId;
  orchestrationSteps?: OrchestrationStepSummary[];
  knowledgeCitations?: KnowledgeCitation[];
}

export type AppViewTab = 'chat' | 'projects' | 'terminal' | 'artifacts';

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  instruction: string;
  createdAt: number;
  updatedAt: number;
}

export type KnowledgeDocCategory = 'doc' | 'spec' | 'reference' | 'code' | 'decision' | 'summary';
export type ProjectKnowledgeCategory = KnowledgeDocCategory;

export interface ProjectKnowledgeDoc {
  id: string;
  projectId: string;
  title: string;
  category: KnowledgeDocCategory;
  content: string;
  summary?: string;
  tags?: string[];
  chunkCount?: number;
  active?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ArtifactItem {
  id: string;
  kind: 'file' | 'image' | 'video' | 'audio';
  title: string;
  subtitle?: string;
  url?: string;
  downloadUrl?: string;
  language?: string;
  content?: string;
  createdAt: number;
  conversationId?: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: ModelId;
  mode?: LoidModeId;
  projectId?: string;
  pinned?: boolean;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type ModelId = string;

export type PresetId = 'default' | 'developer' | 'vision' | 'tutor';

export type VoiceId =
  | 'confident-male'
  | 'serious-male'
  | 'normal-male'
  | 'daniel'
  | 'troy'
  | 'austin'
  | 'pt';

export type ModelAvailability =
  | 'configured'
  | 'probing'
  | 'verified'
  | 'degraded'
  | 'unavailable'
  | 'unsupported'
  | 'unverified';

export type ModelTier = 'default' | 'fast' | 'reasoning' | 'code' | 'vision' | 'session' | 'private';

export type ModelEntityKind =
  | 'model'
  | 'variant'
  | 'alias'
  | 'aggregator'
  | 'agent-service'
  | 'media-tool';

export type CapabilityEvidence = 'measured' | 'catalog-declared' | 'inferred';

export interface ModelCapabilitiesSpec {
  inputModalities: Array<'text' | 'image' | 'file' | 'audio'>;
  outputModalities: Array<'text' | 'json' | 'code' | 'image' | 'video' | 'audio'>;
  streaming: boolean;
  structuredOutput: boolean;
  sessionMemory: boolean;
  tools: boolean;
  maxContextChars?: number;
}

export interface LoidModelOption {
  id: ModelId;
  canonicalId?: string;
  name: string;
  model: string;
  badge: string;
  description: string;
  providerLabel?: string;
  providerId?: string;
  providerModelId?: string;
  adapterId?: string;
  entityKind?: ModelEntityKind;
  aliasOf?: string;
  variantOf?: string;
  origin?: 'neural' | 'core' | 'custom';
  tier?: ModelTier;
  availability?: ModelAvailability;
  providerStatus?: ModelAvailability;
  availabilityReason?: string;
  capabilityEvidence?: CapabilityEvidence;
  capabilities?: ModelCapabilitiesSpec;
  lastProbeLatencyMs?: number | null;
  supportsVision: boolean;
  supportsFileReading?: boolean;
  supportsReasoning?: boolean;
  supportsSessionMemory?: boolean;
  source?: 'builtin' | 'custom';
}

export interface MediaToolSpec {
  id: string;
  name: string;
  category: 'image' | 'video' | 'audio' | 'voice';
  description: string;
  origin: 'neural' | 'core';
  endpoint: string;
  availability: ModelAvailability;
  availabilityReason: string;
}

export interface SoraVideoJobPublic {
  loidTaskId: string;
  prompt: string;
  mode: 'sora' | 'video';
  status: 'processing' | 'completed' | 'failed';
  originLabel: string;
  videoUrl?: string;
  downloadUrl?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomProviderCapabilities {
  vision: boolean;
  files: boolean;
  reasoning: boolean;
  streaming: boolean;
}

export interface CustomProviderTestHistoryEntry {
  testedAt: number;
  ok: boolean;
  latencyMs: number;
  statusText: string;
}

export interface CustomProviderPublicSpec {
  id: string;
  name: string;
  keyName: string;
  model: string;
  endpoint: string;
  type: 'openai' | 'anthropic' | 'get-prompt';
  queryParam?: string;
  badge: string;
  description: string;
  enabled: boolean;
  priority: number;
  fallbackEnabled: boolean;
  isDefault?: boolean;
  hasApiKey: boolean;
  keyHint?: string;
  rateLimitRpm?: number;
  capabilities: CustomProviderCapabilities;
  source: 'vault' | 'env';
  lastTestResult?: CustomProviderTestHistoryEntry;
  failureHistory: CustomProviderTestHistoryEntry[];
  updatedAt: number;
}

export type ObservabilitySubsystemStatus = 'operational' | 'degraded' | 'unavailable' | 'unverified';

export interface ObservabilitySubsystemCheck {
  id: string;
  name: string;
  status: ObservabilitySubsystemStatus;
  latencyMs: number | null;
  checkedAt: number;
  lastError?: string;
  fallbackActive?: string;
  recommendation?: string;
}

export interface ObservabilityReport {
  checkedAt: number;
  traceId?: string;
  overallStatus: ObservabilitySubsystemStatus;
  readiness?: 'ready' | 'degraded' | 'not_ready';
  summary?: string;
  catalogCounts?: {
    cataloged: number;
    configured: number;
    verified: number;
    unavailable: number;
  };
  cacheHit: boolean;
  subsystems: ObservabilitySubsystemCheck[];
}

export type LoidTaskKind =
  | 'video'
  | 'image'
  | 'website'
  | 'game'
  | 'export'
  | 'file'
  | 'multi-agent'
  | 'workflow'
  | 'eval'
  | 'site'
  | 'chat';

export type LoidTaskStatus =
  | 'queued'
  | 'processing'
  | 'verifying'
  | 'awaiting_approval'
  | 'partial'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface LoidTaskRecord {
  id: string;
  kind: LoidTaskKind;
  title: string;
  status: LoidTaskStatus;
  stageLabel: string;
  detail?: string;
  error?: string;
  resultTab?: 'observability' | 'eval' | 'tasks' | 'workflows';
  resultRefId?: string;
  retries: number;
  cancellable: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EvalModelOutcome {
  modelId: string;
  modelName: string;
  usedModelId?: string;
  usedModelName?: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  latencyMs: number;
  status: 'ok' | 'error';
  output: string;
  error?: string;
  rubricScore?: number;
  rubricBreakdown?: {
    completeness: number;
    formatFidelity: number;
    technicalSignals: number;
    latencyScore: number;
  };
}

export interface EvalRunRecord {
  id: string;
  category: string;
  prompt: string;
  createdAt: number;
  outcomes: EvalModelOutcome[];
  preferredModelId?: string;
}

export interface WorkflowStepSpec {
  id: string;
  title: string;
  type: 'analyze' | 'summarize' | 'generate_file' | 'skill_task' | 'connector_action';
  role?: ExpandedAgentRole;
  skillId?: string;
  connectorId?: string;
  preferredModelId?: string;
  fallbackPolicy?: 'strict' | 'compatible' | 'none';
  requiredCapabilities?: {
    vision?: boolean;
    files?: boolean;
    reasoning?: boolean;
    code?: boolean;
    structuredOutput?: boolean;
  };
  requiresApproval: boolean;
  promptTemplate: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStepSpec[];
  createdAt: number;
}

export interface WorkflowRunStepState {
  stepId: string;
  title: string;
  type: WorkflowStepSpec['type'];
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  usedModelId?: string;
  usedModelName?: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed?: boolean;
  routingReason?: string;
  output?: string;
  error?: string;
  durationMs?: number;
}

export interface WorkflowRunRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  status: 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  inputText: string;
  currentStepIndex: number;
  steps: WorkflowRunStepState[];
  createdAt: number;
  updatedAt: number;
}

export interface SkillSpec {
  id: string;
  name: string;
  description: string;
  allowedTools: string[];
  qualityCriteria: string[];
  instruction: string;
}

export interface ModeOption {
  id: LoidModeId;
  label: string;
  description: string;
}

export interface PresetOption {
  id: PresetId;
  label: string;
  description: string;
}

export interface VoiceOption {
  id: VoiceId;
  label: string;
  description: string;
  gender?: 'male' | 'female' | 'neutral';
}

export interface HealthStatus {
  ok: boolean;
  configured: boolean;
  engine?: string;
  keyMode: string;
  customProvidersCount: number;
  totalCatalogEndpoints?: number;
  voiceLiveAvailable: boolean;
  voiceTurnAvailable: boolean;
}

export type SyncStateStatus = 'local-only' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AppSettings {
  preset: PresetId;
  customInstruction: string;
  defaultModel: ModelId;
  defaultMode: LoidModeId;
  userName: string;
  voiceName: VoiceId;
}

export interface LightboxImage {
  src: string;
  name: string;
}

export interface LoidApiParamSpec {
  n: string;
  t: string;
  r: boolean;
  d: string;
  e?: string[];
  h: string;
}

export interface LoidApiEndpointSpec {
  cat: string;
  name: string;
  path: string;
  method: string;
  desc: string;
  params: LoidApiParamSpec[];
  source?: 'core' | 'neural';
}

export interface LoidCatalogResponse {
  categories: Record<string, string>;
  endpoints: LoidApiEndpointSpec[];
}
