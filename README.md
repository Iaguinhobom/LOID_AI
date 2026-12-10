# LOID AI (Cloudflare Workers)

Versão otimizada sem senha de acesso, com suporte a streaming, análise de imagens e múltiplos provedores de IA.

## Como configurar a API Key na Cloudflare

### Opção 1 — Google Gemini ou Vertex AI Express (chaves `AIza...` ou `AQ....`)
No painel da Cloudflare (Workers & Pages -> `loid-ai` -> Settings -> Variables and Secrets) ou via Wrangler:
```bash
npx wrangler secret put GEMINI_API_KEY
```
*(O Worker detecta automaticamente chaves `AQ.` do Vertex AI Express Mode e chaves `AIza` do Google AI Studio.)*

### Opção 2 — Qualquer outra IA (OpenAI, OpenRouter, Groq, DeepSeek, Anthropic, APIs próprias)
Adicione o Secret `PROVIDERS_JSON` com uma lista JSON dos provedores que deseja usar:
```json
[
  {
    "id": "openai-gpt4o",
    "name": "GPT-4o Mini",
    "model": "gpt-4o-mini",
    "endpoint": "https://api.openai.com/v1/chat/completions",
    "apiKey": "SUA_CHAVE_AQUI",
    "badge": "OpenAI",
    "supportsVision": true
  },
  {
    "id": "groq-llama",
    "name": "Llama 3.3 70B",
    "model": "llama-3.3-70b-versatile",
    "endpoint": "https://api.groq.com/openai/v1/chat/completions",
    "apiKey": "SUA_CHAVE_GROQ",
    "badge": "Groq",
    "supportsVision": false
  }
]
```
Para Anthropic (`https://api.anthropic.com/v1/messages`), adicione `"type": "anthropic"`.

## Como publicar
```bash
npm install
npm run deploy
```
