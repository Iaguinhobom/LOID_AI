import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Film,
  Music,
  Pencil,
  ZoomIn,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import type { LightboxImage } from '../types/chat';
import { parseMarkdownBlocks, tokenizeInline } from '../utils/markdown';

interface MarkdownRendererProps {
  content: string;
  onOpenLightbox?: (image: LightboxImage) => void;
  onOpenFileInWorkspace?: (filename: string, language: string, code: string) => void;
}

function InlineContent({ text }: { text: string }) {
  const tokens = tokenizeInline(text);
  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.type) {
          case 'bold':
            return (
              <strong key={idx} className="font-semibold text-[#f7f6f8]">
                {token.value}
              </strong>
            );
          case 'italic':
            return (
              <em key={idx} className="italic text-[#e2dfe7]">
                {token.value}
              </em>
            );
          case 'strike':
            return (
              <del key={idx} className="text-[#8e8a96] line-through">
                {token.value}
              </del>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[0.86em] text-[#ffb4bc]"
              >
                {token.value}
              </code>
            );
          case 'link':
            return (
              <a
                key={idx}
                href={token.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#ff7885] underline decoration-[#f04455]/50 underline-offset-2 transition-colors hover:text-[#ffa3ac]"
              >
                {token.label}
              </a>
            );
          default:
            return <Fragment key={idx}>{token.value}</Fragment>;
        }
      })}
    </>
  );
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/[0.09] bg-[#0a0a0d]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.025] px-3.5 py-2">
        <span className="font-mono text-[11px] font-medium text-[#9e9aa6]">
          {language || 'código'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Código copiado' : 'Copiar código'}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#c5c1cc] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f04455]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-[#e6e3ec]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function FileArtifactCard({
  filename,
  language,
  code,
  onOpenFileInWorkspace,
}: {
  filename: string;
  language: string;
  code: string;
  onOpenFileInWorkspace?: (filename: string, language: string, code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const lineCount = code.split('\n').length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.split('/').pop() || filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[#f04455]/28 bg-[#0b0b11] shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#13121a] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#f04455]/35 bg-[#f04455]/15 text-[#ff7986]">
            <FileCode2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold text-white">{filename}</p>
            <p className="text-[11px] tabular-nums text-[#8e8999]">
              {language} · {lineCount} linhas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenFileInWorkspace && (
            <button
              type="button"
              onClick={() => onOpenFileInWorkspace(filename, language, code)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#f04455]/40 bg-[#f04455]/18 px-2.5 text-xs font-semibold text-[#ffe0e3] transition-colors hover:bg-[#f04455]/30"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Abrir no Editor</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#d4d0dd] hover:bg-white/[0.09]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#d4d0dd] hover:bg-white/[0.09]"
          >
            <Download className="h-3.5 w-3.5 text-[#ff7381]" />
            <span>Baixar</span>
          </button>
        </div>
      </div>

      <pre className="max-h-72 overflow-auto p-3.5 text-[12.5px] leading-relaxed text-[#e6e3ec]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({
  content,
  onOpenLightbox,
  onOpenFileInWorkspace,
}: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-3 text-[15px] leading-[1.68] text-[#e7e5ec] break-words">
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return <CodeBlock key={index} language={block.language} code={block.code} />;
        }

        if (block.type === 'file') {
          return (
            <FileArtifactCard
              key={index}
              filename={block.filename}
              language={block.language}
              code={block.code}
              onOpenFileInWorkspace={onOpenFileInWorkspace}
            />
          );
        }

        if (block.type === 'audio') {
          return (
            <div
              key={index}
              className="my-3 overflow-hidden rounded-2xl border border-[#f04455]/30 bg-gradient-to-br from-[#161117] via-[#111118] to-[#0b0b10] p-4 shadow-lg"
            >
              <div className="flex flex-wrap items-center gap-3.5">
                {block.cover ? (
                  <img
                    src={block.cover}
                    alt={block.title}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 shrink-0 rounded-xl border border-white/[0.1] object-cover"
                  />
                ) : (
                  <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-[#f04455]/35 bg-[#f04455]/15 text-[#ff7b88]">
                    <Music className="h-7 w-7" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium tracking-[0.12em] text-[#ff8793]">
                    MÚSICA · YOUTUBE MP3
                  </p>
                  <h4 className="truncate text-sm font-bold text-white">{block.title}</h4>
                  <p className="mt-0.5 text-xs text-[#9b96a6]">
                    {block.artist || 'YouTube Music'}
                    {block.duration ? ` · ${block.duration}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={block.downloadUrl || block.url}
                    download
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#f04455] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#ff5666] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar MP3</span>
                  </a>
                  {block.sourceUrl && (
                    <a
                      href={block.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir música no YouTube"
                      className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-[#dcd8e4] hover:bg-white/[0.1] hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="mt-3.5">
                <audio controls preload="metadata" src={block.url} className="h-10 w-full" />
              </div>
            </div>
          );
        }

        if (block.type === 'video') {
          return (
            <div
              key={index}
              className="my-3 overflow-hidden rounded-2xl border border-[#f04455]/30 bg-[#0d0d13] shadow-lg"
            >
              <video
                controls
                playsInline
                preload="metadata"
                src={block.url}
                className="max-h-[420px] w-full bg-black"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#121219] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Film className="h-4 w-4 shrink-0 text-[#ff7381]" />
                  <span className="truncate text-xs font-medium text-[#e4e0ec]">
                    {block.title}
                  </span>
                </div>
                <a
                  href={block.downloadUrl || block.url}
                  download="loid-video.mp4"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#f04455] px-3 text-xs font-semibold text-white hover:bg-[#ff5666]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar MP4</span>
                </a>
              </div>
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <div
              key={index}
              className="group relative my-3 inline-block max-w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0d0d12]"
            >
              <button
                type="button"
                onClick={() => onOpenLightbox?.({ src: block.src, name: block.alt })}
                aria-label={`Ampliar imagem: ${block.alt}`}
                className="block max-w-full focus-visible:outline-2 focus-visible:outline-[#f04455]"
              >
                <img
                  src={block.src}
                  alt={block.alt}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto max-w-full object-contain"
                />
              </button>
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-[#111117]/90 px-3 py-2 text-xs text-[#b8b3c2]">
                <span className="truncate">{block.alt}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onOpenLightbox && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox({ src: block.src, name: block.alt })}
                      aria-label="Ampliar imagem"
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2 text-[11px] font-medium text-white hover:bg-white/[0.1]"
                    >
                      <ZoomIn className="h-3 w-3" />
                      <span>Ampliar</span>
                    </button>
                  )}
                  <a
                    href={block.src}
                    download={`${block.alt.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'loid-imagem'}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#f04455]/35 bg-[#f04455]/15 px-2 text-[11px] font-medium text-[#ffd7dc] hover:bg-[#f04455]/25"
                  >
                    <Download className="h-3 w-3" />
                    <span>Baixar</span>
                  </a>
                </div>
              </div>
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={index} className="my-4 border-white/[0.08]" />;
        }

        if (block.type === 'heading') {
          const sizes = {
            1: 'text-xl font-bold text-white mt-4 mb-1',
            2: 'text-lg font-semibold text-white mt-3.5 mb-1',
            3: 'text-base font-semibold text-[#f5f3f7] mt-3 mb-1',
            4: 'text-sm font-semibold text-[#ece9f0] mt-2.5 mb-0.5',
          };
          const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4';
          return (
            <Tag key={index} className={sizes[block.level]}>
              <InlineContent text={block.text} />
            </Tag>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={index}
              className="rounded-lg border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-[14px] text-[#c7c2cf]"
            >
              {block.lines.map((line, i) => (
                <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
                  <InlineContent text={line} />
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={index}
              className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-[#f04455]/80`}
            >
              {block.items.map((item, i) => (
                <li key={i} className="pl-1">
                  <InlineContent text={item} />
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={index} className="my-3 overflow-x-auto rounded-xl border border-white/[0.09]">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-white/[0.09] bg-white/[0.03]">
                  <tr>
                    {block.headers.map((h, i) => (
                      <th key={i} className="px-3.5 py-2.5 font-semibold text-white">
                        <InlineContent text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-white/[0.02]">
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-[#d6d2de] tabular-nums">
                          <InlineContent text={row[cIdx] ?? ''} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const lines = block.text.split('\n');
        return (
          <p key={index}>
            {lines.map((line, lIdx) => (
              <Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                <InlineContent text={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
