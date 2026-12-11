import type { ChatFileAttachment } from '../types/chat';
import {
  MAX_FILES_PER_MESSAGE,
  MAX_RAW_GENERIC_FILE_BYTES,
  makeId,
} from './chatLogic';
import { blobToBase64Data } from './voiceAudio';

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'tsv',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'py',
  'html',
  'htm',
  'css',
  'scss',
  'sql',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'env',
  'log',
  'sh',
  'bash',
  'svg',
  'java',
  'c',
  'cpp',
  'h',
  'go',
  'rs',
  'php',
  'rb',
]);

const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'webm', 'aac']);

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx !== -1 ? name.slice(idx + 1).toLowerCase() : '';
}

function extractReadablePdfText(bytes: Uint8Array): string {
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes);
  const chunks: string[] = [];

  // Extract parenthesized PDF text literals inside BT...ET blocks
  const literalRegex = /\(([^()\\]{2,200}(?:\\.[^()\\]{0,200})*)\)\s*(?:Tj|TJ|')/g;
  let match: RegExpExecArray | null;
  while ((match = literalRegex.exec(raw)) !== null) {
    const cleaned = match[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\([()\\])/g, '$1')
      .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      chunks.push(cleaned);
    }
    if (chunks.join(' ').length > 14000) break;
  }

  if (chunks.length > 0) {
    return chunks.join(' ').replace(/\s{2,}/g, ' ').slice(0, 14000);
  }

  // Fallback: extract printable UTF-8/ASCII runs if uncompressed PDF
  const printable = raw
    .replace(/stream[\s\S]*?endstream/g, ' ')
    .match(/[A-Za-zÀ-ÿ0-9.,;:!?'"()\-_/\s]{16,}/g);
  return printable ? printable.join('\n').slice(0, 10000) : '';
}

export async function readGenericAttachmentFile(
  file: File,
  currentCount: number
): Promise<{ ok: true; attachment: ChatFileAttachment } | { ok: false; error: string }> {
  if (currentCount >= MAX_FILES_PER_MESSAGE) {
    return {
      ok: false,
      error: `Você pode anexar no máximo ${MAX_FILES_PER_MESSAGE} arquivos por mensagem.`,
    };
  }
  if (file.size > MAX_RAW_GENERIC_FILE_BYTES) {
    return {
      ok: false,
      error: `O arquivo "${file.name}" ultrapassa o limite de 15 MB.`,
    };
  }

  const ext = getExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  // Audio file -> transcribe via ObitoTech Whisper (/api/whisper)
  if (mime.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) {
    try {
      const audioBase64 = await blobToBase64Data(file);
      const res = await fetch('/api/whisper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: mime || `audio/${ext || 'mp3'}`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        return {
          ok: false,
          error: data.error || `Não foi possível transcrever o áudio "${file.name}".`,
        };
      }
      return {
        ok: true,
        attachment: {
          id: makeId('file'),
          name: file.name,
          mimeType: mime || `audio/${ext}`,
          sizeBytes: file.size,
          textContent: `Transcrição do áudio (Whisper):\n${data.text}`,
          kind: 'audio',
          status: 'done',
        },
      };
    } catch {
      return { ok: false, error: `Falha ao enviar "${file.name}" para transcrição.` };
    }
  }

  // PDF file
  if (mime === 'application/pdf' || ext === 'pdf') {
    const buf = new Uint8Array(await file.arrayBuffer());
    const extracted = extractReadablePdfText(buf);
    return {
      ok: true,
      attachment: {
        id: makeId('file'),
        name: file.name,
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        textContent:
          extracted ||
          `Arquivo PDF "${file.name}" (${Math.round(file.size / 1024)} KB). PDF comprimido ou baseado em imagens — se desejar ler texto de uma página, tire um print e envie como imagem para OCR.`,
        kind: 'pdf',
        status: 'done',
      },
    };
  }

  // Text / Code / JSON / CSV / XML / SVG / Logs
  if (
    mime.startsWith('text/') ||
    mime.includes('json') ||
    mime.includes('xml') ||
    mime.includes('javascript') ||
    mime.includes('typescript') ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    const rawText = await file.text();
    const truncated =
      rawText.length > 14000
        ? `${rawText.slice(0, 14000)}\n\n[...conteúdo truncado aos primeiros 14.000 caracteres]`
        : rawText;
    return {
      ok: true,
      attachment: {
        id: makeId('file'),
        name: file.name,
        mimeType: mime || 'text/plain',
        sizeBytes: file.size,
        textContent: truncated,
        kind: 'text',
        status: 'done',
      },
    };
  }

  return {
    ok: false,
    error: `Tipo de arquivo não legível diretamente (${file.name}). Envie imagens, textos/código, PDF ou áudio.`,
  };
}
