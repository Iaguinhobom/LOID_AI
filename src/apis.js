/**
 * ARQUIVO ÚNICO DE APIs INTEGRADAS DO LOID AI (Cloudflare Worker)
 * --------------------------------------------------------------
 * O Worker (src/worker.js) importa todas as APIs externas daqui.
 * Para adicionar outra API:
 *   - type: "get-prompt"  -> GET endpoint?prompt=... retornando JSON
 *   - type: "openai"      -> POST /chat/completions padrão OpenAI
 *   - type: "anthropic"   -> POST /v1/messages padrão Anthropic
 *
 * Dica: se o repositório estiver público, evite colar chaves pagas aqui;
 * para chaves privadas use Secrets (GEMINI_API_KEY / PROVIDERS_JSON).
 */

export const BUILTIN_CHAT_APIS = [
  {
    id: "obitotech-claude",
    name: "LOID · Claude (ObitoTech)",
    model: "claude-haiku-5-5",
    endpoint: "https://obitotechapis.devs.surf/ai/claude",
    apiKey: "",
    badge: "ObitoTech",
    description: "Claude via API integrada em src/apis.js (somente texto, sem chave).",
    type: "get-prompt",
    queryParam: "prompt",
    supportsVision: false,
    useAsGeminiFallback: true,
    enabled: true,
  },
];

export const BUILTIN_TTS_CONFIG = {
  enabled: true,
  providerName: "ObitoTech TTS",
  endpoint: "https://obitotechapis.devs.surf/ai/tts",
  voicesEndpoint: "https://obitotechapis.devs.surf/ai/tts/voices",
  defaultVoice: "pt",
  maleVoices: ["daniel", "troy", "austin"],
  femaleVoices: ["autumn", "diana", "hannah"],
};
