# LOID AI — Cloudflare Workers Edition

Plataforma multimodal do **LOID AI** (criado por **Iago Oliveira**), com interface dark carmesim, suporte a streaming SSE, leitura de imagens, modo de voz conversacional e arquivo único centralizado de APIs (`src/apis.js`) + roteamento automático entre **Google AI Studio (`AIza...`)**, **Vertex AI Express Mode (`AQ....`)**, **ObitoTech (Claude + TTS)** e provedores extras via `PROVIDERS_JSON`.

---

## 1. Arquivo único de APIs (`src/apis.js`)

Todas as APIs integradas diretamente no código ficam centralizadas em **`src/apis.js`** (importado pelo `src/worker.js`):
- **`obitotech-claude`**: endpoint `https://obitotechapis.devs.surf/ai/claude` (`type: "get-prompt"`, sem chave).
- **`BUILTIN_TTS_CONFIG`**: endpoint `https://obitotechapis.devs.surf/ai/tts` e `https://obitotechapis.devs.surf/ai/tts/voices` para áudio falado no Modo Voz.

Para adicionar novos provedores sem criar vários Secrets, basta editar **`src/apis.js`** e rodar `npm run deploy`.

> **Importante:** Quando o repositório estiver público no GitHub, mantenha chaves privadas sensíveis em **Secrets** da Cloudflare (`GEMINI_API_KEY` e `PROVIDERS_JSON`) ou no `.dev.vars` local (nunca suba `.dev.vars` para o GitHub).

### Opção A — Google AI Studio (`AIza...`) ou Vertex AI Express Mode (`AQ....`)
```bash
npx wrangler secret put GEMINI_API_KEY
```
- Chaves **`AIza`** e **`AQ.`** possuem fallback automático entre Vertex AI Express Mode (`aiplatform.googleapis.com`) e Generative Language (`generativelanguage.googleapis.com`) com cabeçalho `x-goog-api-key`.
- Para testar localmente com `wrangler dev`, crie `.dev.vars`:
```ini
GEMINI_API_KEY=COLE_SUA_CHAVE_AQUI
```

### Opção B — Outras APIs via Secret `PROVIDERS_JSON`
Suporta `"type": "openai"` (padrão), `"type": "anthropic"` e `"type": "get-prompt"`.

---

## 2. Instalação e publicação pelo Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y git unzip nodejs-lts
cd ~
mkdir -p loid_ai && cd loid_ai
unzip -o ~/storage/downloads/LOID_AI_ATUALIZADO.zip
npm install
npx wrangler login
npm run deploy
```
