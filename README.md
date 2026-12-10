# LOID AI — Cloudflare Workers Edition

Plataforma multimodal do **LOID AI** (criado por **Iago Oliveira**), com interface dark carmesim, suporte a streaming SSE, leitura de imagens, modo de voz conversacional, histórico local e roteamento automático entre chaves **Google AI Studio (`AIza...`)**, **Vertex AI Express Mode (`AQ....`)** e provedores compatíveis com OpenAI / Anthropic via `PROVIDERS_JSON`.

---

## 1. Como configurar a API Key (Gemini / Vertex / Outras IAs)

> **Importante:** Por segurança, nenhuma chave fica gravada no código público nem em formulários do navegador. Configure sempre como **Secret** na Cloudflare ou no arquivo `.env` local (nunca envie `.env` para o GitHub).

### Opção A — Google AI Studio (`AIza...`) ou Vertex AI Express Mode (`AQ....`)
No painel da Cloudflare (**Workers & Pages -> loid-ai -> Settings -> Variables and Secrets**) ou via Wrangler:
```bash
npx wrangler secret put GEMINI_API_KEY
```
- Chaves começando com **`AIza`** usam automaticamente `generativelanguage.googleapis.com/v1beta/models/...` com cabeçalho `x-goog-api-key`.
- Chaves começando com **`AQ.`** usam automaticamente Vertex AI Express Mode (`aiplatform.googleapis.com/v1/publishers/google/models/...`) com cabeçalho `x-goog-api-key`.
- Para testar localmente com `wrangler dev`, crie um arquivo `.dev.vars` na raiz do projeto (ignorado pelo Git):
```ini
GEMINI_API_KEY=COLE_SUA_CHAVE_AQUI
```

### Opção B — Outras APIs (OpenAI, OpenRouter, Groq, DeepSeek, Anthropic)
Adicione o Secret `PROVIDERS_JSON` com uma lista JSON dos provedores extras:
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

---

## 2. Instalação e envio pelo Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y git unzip nodejs-lts
cd ~
mkdir -p loid_ai && cd loid_ai
unzip -o ~/storage/downloads/LOID_AI_ATUALIZADO.zip
npm install
```

Para publicar direto na Cloudflare pelo Termux:
```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

Para enviar o projeto para o seu repositório GitHub:
```bash
git init
git branch -M main
git remote add origin https://github.com/Iaguinhobom/LOID_AI.git || git remote set-url origin https://github.com/Iaguinhobom/LOID_AI.git
git add .
git commit -m "Atualiza LOID AI com novo visual, voz e correcao Gemini"
git push -u origin main
```
*(Se houver histórico anterior diferente no GitHub, faça `git pull --rebase origin main` antes do push ou envie para uma nova branch `git checkout -b redesign-loid && git push -u origin redesign-loid`.)*
