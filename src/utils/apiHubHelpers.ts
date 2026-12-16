import type { LoidApiEndpointSpec, LoidApiParamSpec } from '../types/chat';

export interface SimpleTaskCard {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  actionType: 'sora-modal' | 'endpoint';
  preferredPaths: string[];
  fixedParams?: Record<string, string>;
  defaultParams?: Record<string, string>;
}

export const SIMPLE_TASK_CARDS: SimpleTaskCard[] = [
  {
    id: 'sora-video',
    title: 'Gerar Vídeo · Sora AI',
    subtitle: 'Crie vídeos MP4 apenas com um prompt, sem tokens ou jobId.',
    badge: 'Vídeo IA',
    actionType: 'sora-modal',
    preferredPaths: ['/ai/sora', '/ai/video'],
  },
  {
    id: 'ai-image',
    title: 'Gerar Imagem',
    subtitle: 'Arte em alta definição direto de descrição em português.',
    badge: 'Imagem',
    actionType: 'endpoint',
    preferredPaths: ['/ai/imagine', '/ai/image'],
    defaultParams: { q: 'um templo futurista vermelho sob chuva neon cinematográfica' },
  },
  {
    id: 'ai-chat',
    title: 'Conversar com IA',
    subtitle: 'Pergunte a motores verificados com respostas rápidas.',
    badge: 'Chat',
    actionType: 'endpoint',
    preferredPaths: ['/ai/gpt', '/ai/claude', '/ai/qwen', '/ai/chat'],
    defaultParams: {
      prompt: 'Explique de forma clara como funciona a computação quântica.',
    },
  },
  {
    id: 'voice-tts',
    title: 'Voz & TTS',
    subtitle: 'Transforme textos em áudio limpo pronto para ouvir e baixar.',
    badge: 'Voz',
    actionType: 'endpoint',
    preferredPaths: ['/ai/orpheus', '/ai/tts', '/tools/tts'],
    defaultParams: {
      text: 'Olá, esta é uma demonstração de voz gerada ao vivo pelo LOID AI.',
    },
  },
  {
    id: 'transcribe',
    title: 'Transcrever Áudio',
    subtitle: 'Envie um arquivo de áudio ou informe a URL para transcrever.',
    badge: 'Whisper',
    actionType: 'endpoint',
    preferredPaths: ['/ai/whisper', '/tools/transcribe'],
  },
  {
    id: 'music-download',
    title: 'Música & Download',
    subtitle: 'Busque faixas ou baixe mídia de URLs suportadas.',
    badge: 'Mídia',
    actionType: 'endpoint',
    preferredPaths: ['/downloader/spotify', '/downloader/ytmp3', '/downloader/universal-v2'],
    defaultParams: { q: 'Imagine Dragons Believer' },
  },
  {
    id: 'movies-series',
    title: 'Filmes & Séries',
    subtitle: 'Pesquise filmes ou séries e obtenha links de streaming.',
    badge: 'Streaming',
    actionType: 'endpoint',
    preferredPaths: ['/movie/search', '/movie/stream'],
    defaultParams: { q: 'Avatar' },
  },
  {
    id: 'web-search',
    title: 'Pesquisar Web',
    subtitle: 'Respostas atualizadas ou pesquisa direta na web.',
    badge: 'Busca',
    actionType: 'endpoint',
    preferredPaths: ['/ai/compound', '/search/google', '/search/duckduckgo'],
    defaultParams: {
      prompt: 'Quais as principais novidades tecnológicas desta semana?',
      q: 'inteligência artificial 2026',
    },
  },
  {
    id: 'tools-vision',
    title: 'Remover Fundo / OCR',
    subtitle: 'Suba uma imagem do dispositivo para remover fundo ou ler texto.',
    badge: 'Ferramenta',
    actionType: 'endpoint',
    preferredPaths: ['/tools/removebg', '/tools/ocr', '/ai/analyze'],
  },
];

const INTERNAL_HIDDEN_PARAM_REGEX =
  /^(token|upstreamtoken|jobid|job_id|taskid|task_id|sessionid|session_id|session|chatid|chat_id|conversationid|conversation_id|apikey|api_key|fp|fingerprint|timeout|wait)$/i;

export function isInternalHiddenParam(
  paramName: string,
  _endpointPath?: string,
  fixedParams?: Record<string, string>
): boolean {
  const clean = String(paramName || '').trim();
  if (!clean) return false;
  if (fixedParams && Object.prototype.hasOwnProperty.call(fixedParams, clean)) {
    return true;
  }
  return INTERNAL_HIDDEN_PARAM_REGEX.test(clean);
}

export type ParamUiControlType =
  | 'file'
  | 'enum'
  | 'boolean'
  | 'number'
  | 'json'
  | 'textarea'
  | 'text';

const FRIENDLY_PARAM_LABELS: Record<string, string> = {
  prompt: 'Descrição / Prompt',
  q: 'Pesquisa ou comando',
  query: 'Pesquisa',
  text: 'Texto',
  msg: 'Mensagem',
  message: 'Mensagem',
  messages: 'Mensagens (JSON)',
  url: 'Link (URL)',
  image: 'Imagem (arquivo ou URL)',
  file: 'Arquivo',
  audio: 'Áudio',
  voice: 'Voz',
  model: 'Modelo',
  lang: 'Idioma',
  to: 'Idioma de destino',
  from: 'Idioma de origem',
  style: 'Estilo',
  system: 'Instrução do sistema',
};

export function getFriendlyParamLabel(paramName: string): string {
  const key = String(paramName || '').toLowerCase().trim();
  return FRIENDLY_PARAM_LABELS[key] || paramName;
}

export function inferParamUiControl(param: LoidApiParamSpec): ParamUiControlType {
  const name = (param.n || '').toLowerCase();
  const type = (param.t || '').toLowerCase();

  if (type === 'file' || type === 'binary') return 'file';
  if (param.e && param.e.length > 0) return 'enum';
  if (type === 'boolean' || type === 'bool') return 'boolean';
  if (type === 'number' || type === 'int' || type === 'integer') return 'number';
  if (
    type === 'array' ||
    type === 'json' ||
    type === 'object' ||
    /^(messages|history|actions|tools)$/.test(name)
  ) {
    return 'json';
  }
  if (/^(prompt|text|message|msg|system|content|code|html|script|query|q)$/.test(name)) {
    return 'textarea';
  }
  return 'text';
}

export function validateEndpointParams(
  endpoint: LoidApiEndpointSpec,
  values: Record<string, string>,
  simpleMode: boolean,
  fixedParams?: Record<string, string>
): string | null {
  for (const p of endpoint.params) {
    if (simpleMode && isInternalHiddenParam(p.n, endpoint.path, fixedParams)) {
      continue;
    }
    if (!p.r) continue;
    const val = (values[p.n] ?? p.d ?? '').trim();
    if (!val) {
      return `Preencha o campo obrigatório "${getFriendlyParamLabel(p.n)}".`;
    }
    if (inferParamUiControl(p) === 'json') {
      try {
        JSON.parse(val);
      } catch {
        return `O campo "${getFriendlyParamLabel(p.n)}" precisa ser um JSON válido.`;
      }
    }
  }
  return null;
}

export function buildExecutionParams(
  endpoint: LoidApiEndpointSpec,
  values: Record<string, string>,
  fixedParams?: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of endpoint.params) {
    const fixed = fixedParams?.[p.n];
    const val = fixed !== undefined ? fixed : values[p.n] ?? p.d ?? '';
    if (val !== '') {
      out[p.n] = val;
    }
  }
  // Also preserve __file__ payload if attached
  for (const [k, v] of Object.entries(values)) {
    if (v && !out[k]) out[k] = v;
  }
  return out;
}

export function formatFriendlyApiError(status: number, rawError?: string): string {
  const msg = String(rawError || '').trim();
  if (/<!doctype|<html|error code:\s*1000|cloudflare/i.test(msg)) {
    return 'Este servidor externo está temporariamente bloqueado ou indisponível no momento. Tente outra API equivalente.';
  }
  if (status === 418 || /418/i.test(msg)) {
    return 'Provedor externo recusou a requisição (HTTP 418). Selecione outra rota semelhante.';
  }
  if (status === 404) {
    return 'Recurso ou rota não encontrada no provedor.';
  }
  if (status >= 500) {
    return msg || `Serviço externo indisponível (HTTP ${status}).`;
  }
  return msg || `Não foi possível concluir a chamada (HTTP ${status}).`;
}
