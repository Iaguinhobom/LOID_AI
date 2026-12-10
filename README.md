# LOID AI (Cloudflare Workers)

Versão otimizada sem senha de acesso, com suporte a streaming e análise de imagens (multimodal) via Gemini API.

## Como publicar na Cloudflare

1. Instale o Wrangler (ou use `npx wrangler`):
   ```bash
   npm install
   npx wrangler login
   ```
2. Configure o Secret da API Gemini no Worker:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
3. Publique o site e a API:
   ```bash
   npm run deploy
   ```
