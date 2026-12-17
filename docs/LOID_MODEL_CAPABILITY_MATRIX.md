# LOID AI — Matriz de Modelos, Capacidades & Adapters (Registry 2.0)

> Fonte técnica real: `server/apisConfig.ts`, `server/modelRegistry.ts`, `server/modelAdapters.ts`.

## 1. Taxonomia e Estados de Disponibilidade

O **Model Registry 2.0** separa explicitamente **estado do provedor**, **estado do modelo** e **evidência de capacidade**:

- **Estados de Disponibilidade (`ModelAvailability`)**:
  - `verified`: respondido ou sondado ao vivo com sucesso dentro da janela recente de TTL (`measured`).
  - `configured`: cadastrado no catálogo ou cofre sem probe vivo recente; nunca exibido como verificado.
  - `probing`: sondagem ativa em andamento.
  - `unverified`: descoberto ou estático sem evidência ao vivo recente.
  - `degraded`: respondeu com erro parcial, latência elevada ou oscilação recente.
  - `unavailable`: indisponível ou bloqueado na origem (ex.: HTTP 403 / CF 1000 / timeout).
  - `unsupported`: incompatível com a entrada solicitada (ex.: imagem em modelo somente-texto).

- **Entidades (`ModelEntityKind`)**:
  - `model`: modelo concreto executável.
  - `variant`: variação comportamental do mesmo backend (ex.: `warmgpt-normal`, `warmgpt-anti-hero`, `warmgpt-sad`, `warmgpt-angry`).
  - `aggregator`: rota combinada (ex.: `omega-compound`, `omega-ai-chat-unified`).
  - `alias`: identificador de compatibilidade mapeado explicitamente via `MODEL_ALIAS_TARGETS` (`loid-balanced` -> `gpt-5.4-mini`, `loid-deep` -> `omega-deepseek`, `loid-fast` -> `qwen3.8-27b`, `obitotech-claude` -> `omega-claude`, `imagine` -> `nano-banana`), preservando rastreabilidade (`aliasOf`, `resolvedViaAlias`).

## 2. Protocolos & Adapters (`server/modelAdapters.ts`)

| Adapter ID | Protocolo Upstream | Capacidades Declaradas | Regras de Segurança & Sondagem |
| --- | --- | --- | --- |
| `duck-openai` | `GET /ai/duck` + `POST /ai/chat` (fallback explícito configurável) | Chat, Raciocínio (varia por modelo), Leitura textual | Nunca aceita visão nativa direta sem pré-processamento |
| `get-prompt` | `GET ?<queryParam>=...` (Qwen, GPT-OSS, Mistral, Command, DeepSeek, Kimi, Perplexity, etc.) | Chat, Raciocínio (em modelos reasoner/deep) | Bloqueio anti-SSRF em host/IP |
| `warmgpt-session` | `GET /ai/warmgpt` com `session` determinística + `style` | Memória de sessão isolada por `conversationId` | Marcado como `variant` |
| `omega-vision` | `GET /api/ai/gpt-4o-mini?prompt=...&imageUrl=...` (Core / Neural) | Visão nativa (`supportsVision: true`) apenas para URLs HTTPS públicas válidas | Bloqueia URLs privadas / loopback via `isAllowedAdapterEndpoint` |
| `omega-chat` | Endpoints diretos OmegaTech (`gpt-5`, `claude`, `gemini`, `deepseek`, `llama`, `grok`, `compound`, `unified`) | Chat / Agregação conforme modelo | Respostas HTML/CF 1000 classificadas como erro de upstream |
| `omega-action-session` | `GET /api/ai/{Aicli,Mimo,chatday,Secret}?action=...` | `action=chat` / `action=models` / `action=session` | Novos modelos descobertos nascem como `unverified` até probe |
| `omega-agents` | Endpoint multi-passo com `auto_approve=false` por padrão | Pesquisa e composição controlada | Ações mutantes exigem gate humano |
| `omega-aitool` | Ferramenta textual OmegaTech | Análise/resposta curta | Somente leitura |
| `omega-manus` | `action=list` em sondagem; execução autônoma protegida | Listagem de tarefas / execução com aprovação | Bloqueado por `APPROVAL_REQUIRED` se não aprovado explicitamente |
| `omega-media-async` | Jobs assíncronos de vídeo (Sora / Veo) | Geração assíncrona de mídia | Executado via `/api/sora/*`, não no pipeline de chat síncrono |
| `custom-vault` | Modelos configurados pelo usuário no Cofre AES-256 (`server/providerVault.ts`) | Declaradas por provedor (`vision`, `files`, `reasoning`) | Nasce `configured` até passar no teste ao vivo |

## 3. Resolução Estrita & Rastreabilidade

- `resolveExecutableModelStrict(modelId)` rejeita IDs inexistentes com `MODEL_NOT_FOUND` (nunca cai silenciosamente em outro modelo).
- `validateModelCapabilitiesForInput()` bloqueia envios incompatíveis (ex.: `vision: false` recebendo imagem sem descrição prévia) retornando `UNSUPPORTED_CAPABILITY`.
- Toda resposta retorna `requestedModelId`, `usedModelId`, `providerId`, `adapterId`, `fallbackUsed` e `fallbackReason` quando aplicável.
- Probes ao vivo podem ser acionados individualmente por `POST /api/models/:id/probe`.
