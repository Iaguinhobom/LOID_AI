import type { AdapterErrorCode } from '../modelAdapters';

const NON_RETRYABLE_ERRORS = new Set<AdapterErrorCode>([
  'UNSUPPORTED_CAPABILITY',
  'SSRF_BLOCKED',
  'APPROVAL_REQUIRED',
  'NO_ENDPOINT',
]);

export function shouldRetryNodeAttempt(params: {
  attempt: number;
  maxRetries: number;
  errorCode?: AdapterErrorCode;
  aborted?: boolean;
}): { retry: boolean; delayMs: number; reason: string } {
  if (params.aborted) {
    return { retry: false, delayMs: 0, reason: 'Execução cancelada.' };
  }
  if (params.errorCode && NON_RETRYABLE_ERRORS.has(params.errorCode)) {
    return {
      retry: false,
      delayMs: 0,
      reason: `Erro não transitório (${params.errorCode}) não deve ser repetido.`,
    };
  }
  if (params.attempt > params.maxRetries) {
    return {
      retry: false,
      delayMs: 0,
      reason: `Limite de retentativas atingido (${params.maxRetries}).`,
    };
  }
  const delayMs = Math.min(450, 120 * params.attempt);
  return {
    retry: true,
    delayMs,
    reason: 'Falha transitória elegível para nova tentativa.',
  };
}
