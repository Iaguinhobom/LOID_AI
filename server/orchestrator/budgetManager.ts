import type { BudgetLimits, BudgetState } from './types';

export const DEFAULT_BUDGET_LIMITS: BudgetLimits = {
  maxSteps: 8,
  maxRetriesPerStep: 1,
  maxTotalCalls: 14,
  maxConcurrency: 3,
  stepTimeoutMs: 12000,
  totalTimeoutMs: 42000,
};

export function createBudgetState(limits: Partial<BudgetLimits> = {}): {
  limits: BudgetLimits;
  state: BudgetState;
} {
  return {
    limits: {
      ...DEFAULT_BUDGET_LIMITS,
      ...limits,
      maxConcurrency: Math.max(1, Math.min(4, limits.maxConcurrency ?? DEFAULT_BUDGET_LIMITS.maxConcurrency)),
    },
    state: {
      callsUsed: 0,
      retriesUsed: 0,
      startedAt: Date.now(),
    },
  };
}

export function canConsumeModelCall(
  state: BudgetState,
  limits: BudgetLimits
): { ok: true } | { ok: false; reason: string } {
  const elapsed = Date.now() - state.startedAt;
  if (elapsed > limits.totalTimeoutMs) {
    state.exceededReason = `Tempo total máximo do plano excedido (${limits.totalTimeoutMs}ms).`;
    return { ok: false, reason: state.exceededReason };
  }
  if (state.callsUsed >= limits.maxTotalCalls) {
    state.exceededReason = `Orçamento de chamadas atingido (${state.callsUsed}/${limits.maxTotalCalls}).`;
    return { ok: false, reason: state.exceededReason };
  }
  return { ok: true };
}

export function consumeModelCall(state: BudgetState, isRetry = false): void {
  state.callsUsed += 1;
  if (isRetry) state.retriesUsed += 1;
}
