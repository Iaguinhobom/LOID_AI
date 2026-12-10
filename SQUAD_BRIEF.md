# Brief para o esquadrão de IAs — LOID AI 0.1.0

Revise o projeto como uma equipe técnica. Não faça reescrita ampla nem adicione recursos sem apontar o motivo.

## Missão 1 — Auditoria de segurança
Revise `src/worker.js`: sessão/cookies, validação de origem, exposição de segredos, tamanho de requisição, chamadas ao provedor, mensagens de erro e riscos de abuso. Liste achados por severidade e proponha correções pequenas.

## Missão 2 — Compatibilidade de provedores
Revise o adaptador OpenAI-compatible e o formato anunciado pela NabeesTech. Não afirme compatibilidade sem evidência. Verifique como distinguir conteúdo final de campos de reasoning e como tratar respostas vazias, erros 401/429 e timeouts.

## Missão 3 — UX e mobile
Revise `public/index.html`, `public/styles.css` e `public/app.js` em telas estreitas. Procure overflow, botões sem ação, acessibilidade, estados vazios e erros de interação. Preserve a identidade LOID.

## Missão 4 — Arquitetura e escala
Avalie opções Cloudflare D1/KV, autenticação por usuário, streaming e cadastro de múltiplos provedores. Não implemente ainda; entregue comparativo de complexidade, custo/limites e riscos.

## Entrega obrigatória
Para cada achado: arquivo/trecho, impacto, como reproduzir, correção sugerida e teste de regressão. Não altere chaves nem solicite tokens no chat. Não faça deploy.
