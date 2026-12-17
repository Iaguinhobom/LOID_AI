# LOID AI — Execução, QA Honesto, Eval Lab & Limitações Conhecidas

> Fontes técnicas reais: `server/siteQaEngine.ts`, `server/gamePipeline.ts`, `server/evalLabService.ts`, `server/taskCenterService.ts`.

## 1. Honestidade no Site QA & Game QA

Os relatórios produzidos por `runSiteQaAnalysis()` (`server/siteQaEngine.ts`) e `validateModularGameFiles()` (`server/gamePipeline.ts`) separam explicitamente o que foi analisado estaticamente do que exige navegador real:

- **`staticChecks`**: verificação determinística no HTML/CSS/JS gerado — detecção de `DOCTYPE`, `<meta name="viewport">`, estrutura semântica, `lang`, contraste básico, links inseguros (`javascript:`), `new Function`, existência de loop `requestAnimationFrame` em jogos, resize/restart e estados de gameplay/HUD/WebAudio.
- **`runtimeBrowserQa`**: retorna explicitamente `{ status: 'not_run', reason: '...' }` quando o ambiente do servidor não executou Playwright/Chromium contra a página publicada em `/s/:slug`. O LOID nunca afirma que houve renderização visual aprovada se apenas checagens estáticas foram rodadas.
- **`runSiteQaPatchCycle()`**: permite ciclo estruturado de inspeção + aplicação de correções seguras no código gerado + nova reanálise estática rastreada.

## 2. Eval Lab & Rubricas Objetivas

`server/evalLabService.ts` executa prompts comparativos em até 4 modelos reais em paralelo, aplicando:
- Resolução estrita (`resolveExecutableModelStrict`) — modelos inválidos são reportados com erro sem fallback mascarado.
- Pontuação por rubrica objetiva (`scoreEvalOutputRubric()` de `0` a `100` avaliando sucesso, completude, formatação estruturada, relevância ao prompt e latência medida).
- Leaderboard agregado por categoria (`getEvalLeaderboardByCategory()`) consultado pelo roteador multi-agente e pelo motor de workflows.

## 3. Persistência e Estado Após Reinício

- No servidor Node (`server.ts` + `server/localPersistence.ts`), tarefas e histórico de Eval são persistidos de forma atômica em `.loid-tasks.json` e `.loid-eval.json`. Tarefas que estavam em `processing` ou `queued` antes de uma queda/reinício são reidratadas como `failed` com explicação explícita (`"Execução interrompida por reinício do servidor"`).
- No Cloudflare Worker, tarefas e histórico de Eval permanecem por instância ativa salvo quando vinculados a KV/R2 para hospedagem `/s/:slug` e jobs Sora.
