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
  mode?: LoidModeId;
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

export type ModelAvailability = 'verified' | 'degraded' | 'unavailable' | 'unverified';
export type ModelTier = 'default' | 'fast' | 'reasoning' | 'code' | 'vision' | 'session' | 'private';

export interface LoidModelOption {
  id: ModelId;
  name: string;
  model: string;
  badge: string;
  description: string;
  providerLabel?: string;
  origin?: 'neural' | 'core' | 'custom';
  tier?: ModelTier;
  availability?: ModelAvailability;
  availabilityReason?: string;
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
