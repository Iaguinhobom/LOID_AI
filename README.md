# LOID AI

React + Vite com backend em Cloudflare Worker (`server/worker.ts`).

## Comandos

- `npm install`
- `npm run dev` — ambiente local
- `npm run lint` — checagem de tipos
- `npm test` — testes
- `npm run deploy` — build e publicação

## Segredos

- `APP_ACCESS_PASSWORD`: exigido para sobrescrever, renomear, restaurar ou apagar sites publicados.
  Cadastre com `npx wrangler secret put APP_ACCESS_PASSWORD`.
