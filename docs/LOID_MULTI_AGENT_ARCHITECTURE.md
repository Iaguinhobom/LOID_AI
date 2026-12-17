# LOID AI — Arquitetura Modular Multi-Agente (DAG Orchestrator)

> Fonte técnica real: `server/orchestrator/*.ts` e `server/workflowEngine.ts`.

## 1. Visão Geral

O núcleo de orquestração (`server/orchestrator/`) substitui pipelines lineares fixos por um motor modular em DAG (Grafo Acíclico Direcionado), totalmente compatível com **Node.js (Express)** e **Cloudflare Workers** (zero uso de `node:fs`):

1. **`agentRegistry.ts`**: Define 14 papéis especializados (`ORCHESTRATOR_PLANNER`, `ARCHITECT`, `RESEARCHER`, `FRONTEND_DEVELOPER`, `BACKEND_DEVELOPER`, `GAME_ENGINEER`, `QA_ENGINEER`, `CODE_REVIEWER`, `SECURITY_REVIEWER`, `COPY_UX_WRITER`, `DOCUMENTATION_AGENT`, `MEDIA_CREATOR`, `TOOL_OPERATOR`, `SYNTHESIZER`), cada um com ferramentas permitidas, capacidades exigidas (`requiresReasoning`, `requiresCode`, `requiresStructuredOutput`, etc.), tiers preferidos e política de fallback padrão.
2. **`planner.ts`**:
   - **Fast Path (`simpleFastPath: true`)**: Prompts conversacionais simples executam em 1 único nó (`DIRECT`) sem overhead multi-agente nem registro supérfluo no Task Center.
   - **Complex DAG (`buildExecutionDagPlan`)**: Tarefas complexas, modo `deep`, sites, jogos ou auditorias de segurança criam um grafo acíclico validado via `validateDagAcyclic()` com ramos paralelos independentes convergindo para nós de QA/Segurança e Síntese Final.
3. **`scheduler.ts`**: Executa o DAG em ondas topológicas respeitando dependências, concorrência limitada (`MAX_CONCURRENCY = 4`), propagação de `AbortSignal`, política estrita de falha em nós críticos (falha crítica não gera falso `ok: true`) e pausa em `awaiting_approval` quando há `requiresApproval: true` sem aprovação explícita.
4. **`modelRouter.ts`**: Seleciona o melhor modelo por nó considerando disponibilidade (`verified` > `configured` > `degraded`), capacidades obrigatórias (`vision`, `fileReading`, `reasoning`), tier preferido, score histórico do Eval Lab e latência de probe, respeitando `fallbackPolicy` (`strict`, `none`, `compatible`).
5. **`budgetManager.ts` & `retryManager.ts`**: Controlam limite máximo de chamadas, tempo total e retries por etapa (pula retry imediatamente em erros não-recuperáveis como `UNSUPPORTED_CAPABILITY`, `MODEL_NOT_FOUND` ou `APPROVAL_REQUIRED`).
6. **`workspaceManager.ts` & `artifactManager.ts`**: `SharedAgentWorkspace` versiona arquivos por agente, detecta conflitos quando múltiplos agentes editam o mesmo arquivo e registra artefatos estruturados sem perda silenciosa.
7. **`reviewer.ts` & `contextManager.ts`**: Compactam contexto de dependências anteriores com orçamento de caracteres e auditam código/saídas buscando segredos vazados, `eval`/`new Function` inseguro e qualidade de entrega.

## 2. Roteamento Dinâmico em Workflows

Em `server/workflowEngine.ts`, etapas de workflow não usam mais um modelo fixo hardcoded: cada etapa consulta `selectBestModelForTask()` combinando requisitos do papel (`skillId`), histórico do Eval Lab (`getEvalLeaderboardByCategory()`) e estado atual do catálogo, registrando `usedModelId`, `usedModelName`, `providerId`, `adapterId` e `routingReason` por etapa.
