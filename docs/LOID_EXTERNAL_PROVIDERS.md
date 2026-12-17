# LOID AI — Provedores Externos, Cofre AES-256 & Paridade Node/Worker

> Fontes técnicas reais: `server/providerVault.ts`, `server/connectorVault.ts`, `server/modelAdapters.ts`, `server.ts`, `server/worker.ts`.

## 1. Segurança de Segredos e Anti-SSRF

- **Cofre Criptografado (`server/providerVault.ts` e `server/connectorVault.ts`)**:
  - Chaves de API pessoais e tokens OAuth são armazenados com **AES-256-GCM** no servidor, usando cookies assinados por sessão (`HttpOnly`, `Secure`, `SameSite=None`).
  - Nenhuma chave secreta trafega em `src/`, `localStorage`, Firestore, mensagens de erro ou no exportador ZIP (`server/devZipExporter.ts`).
- **Guarda Anti-SSRF (`isAllowedAdapterEndpoint` / `isAllowedMediaProxyTarget`)**:
  - Bloqueia protocolos não-HTTP(S), `localhost`, `.internal`, `.local`, endereços IPv4 privados (`10.x`, `127.x`, `169.254.x`, `172.16-31.x`, `192.168.x`) e IPv6 loopback/link-local (`::1`, `fc00:`, `fe80:`).

## 2. Variáveis de Ambiente Esperadas

Consulte `.env.example`:
- `LOID_VAULT_MASTER_KEY` / `SESSION_SECRET`: recomendadas com >= 16 caracteres para persistência das chaves entre reinícios no Node/Worker.
- `PROVIDERS_JSON`: lista opcional JSON de provedores customizados carregados pelo servidor.
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`, `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`, `NOTION_*`, `SLACK_*`, `GOOGLE_*`: necessárias apenas quando o usuário ativar OAuth 3P real para os respectivos conectores.

## 3. Paridade de Rotas Node (`server.ts`) ↔ Cloudflare Worker (`server/worker.ts`)

Ambas as execuções expõem os mesmos contratos críticos:
- `GET /api/health`, `GET /api/models`, `POST /api/models/refresh`, `POST /api/models/:id/probe`
- `GET /api/orchestrator/capabilities`
- `GET /api/observability`
- `GET /api/eval/history`, `GET /api/eval/leaderboard`, `POST /api/eval/run`, `POST /api/eval/vote`
- `GET /api/tasks`, `POST /api/tasks/:id/cancel`, `DELETE /api/tasks/:id`
- `GET /api/skills`, `GET /api/workflows`, `POST /api/workflows`, `POST /api/workflows/run`, `POST /api/workflows/runs/:id/approve`, `POST /api/workflows/runs/:id/cancel`
- `POST /api/chat` (retornando `requestedModel`, `model`, `providerId`, `adapterId`, `fallbackUsed`, `fallbackReason`, `orchestrationSteps`), `POST /api/voice/turn`, `/api/sites/*`, `/s/:slug`
- Somente local em desenvolvimento (`server.ts`): `/api/dev-export/LOID_AI_ATUALIZADO.zip` e persistência em disco local (`.loid-tasks.json`, `.loid-eval.json`, `.loid-sites.json`, `.loid-vault.enc`) — ausentes no Worker por ausência de sistema de arquivos persistente.
