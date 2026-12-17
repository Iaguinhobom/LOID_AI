import type { DagTaskNode, TaskNodeExecutionState } from './types';

export function buildNodeScopedContext(params: {
  node: DagTaskNode;
  completedStates: Map<string, TaskNodeExecutionState>;
  extraProjectContext?: string;
  maxChars?: number;
}): string {
  const maxChars = params.maxChars ?? 3600;
  const parts: string[] = [];

  if (params.extraProjectContext?.trim()) {
    parts.push(`[Contexto do Projeto]:\n${params.extraProjectContext.trim().slice(0, 1200)}`);
  }

  for (const depId of params.node.dependsOn) {
    const depState = params.completedStates.get(depId);
    if (depState?.status === 'completed' && depState.output) {
      parts.push(
        `[Saída da etapa anterior "${depState.title}" (${depState.role})]:\n${depState.output.slice(0, 1500)}`
      );
    }
  }

  const contextHeader = parts.length > 0 ? `${parts.join('\n\n')}\n\n` : '';
  return `${contextHeader}[Tarefa atual — ${params.node.title}]:\n${params.node.prompt}`.slice(
    0,
    maxChars
  );
}
