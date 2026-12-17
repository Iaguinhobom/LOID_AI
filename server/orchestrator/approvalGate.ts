import type { ApprovalGateRequest, DagTaskNode } from './types';

const HIGH_RISK_ACTION_PATTERN =
  /\b(deploy|publicar\s+em\s+produ[çc][aã]o|apagar|deletar|remover\s+banco|drop\s+table|enviar\s+mensagem\s+externa|disparar\s+webhook|auto_approve|manus\s+create|executar\s+shell)\b/i;

export function inspectNodeApprovalRequirement(node: DagTaskNode): ApprovalGateRequest | null {
  if (node.requiresApproval || HIGH_RISK_ACTION_PATTERN.test(`${node.title} ${node.prompt}`)) {
    return {
      gateId: `gate_${node.id}_${Date.now().toString(36)}`,
      nodeId: node.id,
      role: node.role,
      actionTitle: node.title,
      riskLevel: node.requiresApproval ? 'high' : 'medium',
      reason:
        node.approvalReason ||
        `A etapa "${node.title}" (${node.role}) envolve ação externa, escrita sensível ou operação de alto impacto e requer aprovação humana explícita.`,
      createdAt: Date.now(),
    };
  }
  return null;
}

export function resolveApprovalGate(
  gate: ApprovalGateRequest,
  approved: boolean
): ApprovalGateRequest {
  return {
    ...gate,
    approved,
    resolvedAt: Date.now(),
  };
}
