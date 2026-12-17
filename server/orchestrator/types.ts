import type {
  ExpandedAgentRole,
  ModelAvailability,
  ModelTier,
  OrchestrationStepSummary,
} from '../../src/types/chat';
import type { RegisteredAiModel } from '../modelRegistry';

export type TaskStrategy = 'direct' | 'tool-media' | 'web-forge' | 'game-forge' | 'multi-agent';

export interface RequiredModelCapabilities {
  vision?: boolean;
  files?: boolean;
  reasoning?: boolean;
  code?: boolean;
  structuredOutput?: boolean;
  sessionMemory?: boolean;
}

export type FallbackPolicy = 'strict' | 'compatible' | 'none';

export interface AgentRoleDefinition {
  role: ExpandedAgentRole;
  label: string;
  description: string;
  skillId?: string;
  allowedTools: string[];
  requiredCapabilities: RequiredModelCapabilities;
  preferredTiers: ModelTier[];
  fallbackPolicy: FallbackPolicy;
  acceptanceCriteria: string[];
  systemPrompt: string;
}

export interface RoutingCandidateScore {
  modelId: string;
  modelName: string;
  providerId: string;
  adapterId: string;
  score: number;
  reasons: string[];
}

export interface RoutingDecision {
  ok: boolean;
  selectedModel?: RegisteredAiModel;
  fallbackChain: RegisteredAiModel[];
  requestedPreferredId?: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  providerId?: string;
  adapterId?: string;
  rationale: string;
  scoredCandidates: RoutingCandidateScore[];
  error?: string;
}

export interface DagTaskNode {
  id: string;
  role: ExpandedAgentRole;
  title: string;
  prompt: string;
  dependsOn: string[];
  requiredCapabilities: RequiredModelCapabilities;
  preferredModelId?: string;
  fallbackPolicy: FallbackPolicy;
  requiresApproval?: boolean;
  approvalReason?: string;
  expectedOutputKind?: 'text' | 'plan' | 'code' | 'review' | 'json';
}

export interface DagPlan {
  planId: string;
  strategy: TaskStrategy;
  reason: string;
  simpleFastPath: boolean;
  nodes: DagTaskNode[];
}

export type TaskNodeStatus =
  | 'pending'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'skipped';

export interface TaskNodeExecutionState {
  nodeId: string;
  role: ExpandedAgentRole;
  title: string;
  status: TaskNodeStatus;
  startedAt?: number;
  finishedAt?: number;
  durationMs: number;
  attempts: number;
  usedModelId?: string;
  usedModelName?: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  routingRationale?: string;
  output?: string;
  error?: string;
  reviewApproved?: boolean;
  reviewNotes?: string;
}

export interface BudgetLimits {
  maxSteps: number;
  maxRetriesPerStep: number;
  maxTotalCalls: number;
  maxConcurrency: number;
  stepTimeoutMs: number;
  totalTimeoutMs: number;
}

export interface BudgetState {
  callsUsed: number;
  retriesUsed: number;
  startedAt: number;
  exceededReason?: string;
}

export interface ApprovalGateRequest {
  gateId: string;
  nodeId: string;
  role: ExpandedAgentRole;
  actionTitle: string;
  riskLevel: 'high' | 'medium';
  reason: string;
  createdAt: number;
  approved?: boolean;
  resolvedAt?: number;
}

export interface WorkspacePatch {
  path: string;
  type: 'html' | 'css' | 'js' | 'ts' | 'json' | 'md' | 'txt' | 'other';
  content: string;
  authorAgent: ExpandedAgentRole;
  summary: string;
}

export interface ArtifactVersionRecord {
  version: number;
  createdAt: number;
  authorAgent: ExpandedAgentRole;
  summary: string;
  modifiedPaths: string[];
  files: Array<{ path: string; type: string; content: string }>;
}

export interface SharedWorkspaceSnapshot {
  files: Record<string, { path: string; type: string; content: string; lastAuthor: ExpandedAgentRole }>;
  versions: ArtifactVersionRecord[];
  conflicts: string[];
  lastUpdatedAt: number;
}

export interface OrchestrationExecutionReport {
  ok: boolean;
  planId: string;
  strategy: TaskStrategy;
  finalOutput: string;
  usedModelId: string;
  usedModelName: string;
  requestedModelId: string;
  requestedModelName: string;
  providerId: string;
  adapterId: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  steps: OrchestrationStepSummary[];
  nodeStates: TaskNodeExecutionState[];
  budgetState: BudgetState;
  pendingApprovalGate?: ApprovalGateRequest;
  workspaceSnapshot?: SharedWorkspaceSnapshot;
  cancelled?: boolean;
  error?: string;
}

export type AvailabilityWeightMap = Record<ModelAvailability, number>;
