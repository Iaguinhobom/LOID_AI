import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Download,
  Gamepad2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { detectGameDimensionTag, injectArcadeBridgeHtml } from '../utils/gameArcade';

interface GameArcadePlayerProps {
  filename: string;
  code: string;
  compact?: boolean;
  onShowCode?: () => void;
  onDownload?: () => void;
}

const TOUCH_KEYS = {
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  actionA: { key: ' ', code: 'Space', keyCode: 32 },
  actionB: { key: 'Enter', code: 'Enter', keyCode: 13 },
} as const;

export function GameArcadePlayer({
  filename,
  code,
  compact = false,
  onShowCode,
  onDownload,
}: GameArcadePlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const modalIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [resetSeed, setResetSeed] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [touchPadOpen, setTouchPadOpen] = useState(false);

  const dimensionTag = useMemo(
    () => detectGameDimensionTag(code, filename),
    [code, filename]
  );

  const bridgedHtml = useMemo(() => injectArcadeBridgeHtml(code), [code]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const sendVirtualKey = (
    spec: { key: string; code: string; keyCode: number },
    eventType: 'keydown' | 'keyup'
  ) => {
    const activeFrame = fullscreen ? modalIframeRef.current : iframeRef.current;
    activeFrame?.contentWindow?.postMessage(
      {
        source: 'loid-arcade-pad',
        type: 'key',
        event: eventType,
        key: spec.key,
        code: spec.code,
        keyCode: spec.keyCode,
      },
      '*'
    );
  };

  const renderTouchGamepad = () => (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.09] bg-[#0B0B11]/95 px-3.5 py-2.5 backdrop-blur-md select-none">
      {/* D-Pad */}
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Direcional do jogo">
        <span />
        <button
          type="button"
          aria-label="Mover para cima"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.up, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <span />
        <button
          type="button"
          aria-label="Mover para esquerda"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.left, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Mover para baixo"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.down, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Mover para direita"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.right, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Action Buttons A / B */}
      <div className="flex items-center gap-2.5" role="group" aria-label="Botões de ação">
        <button
          type="button"
          aria-label="Botão B ou Confirmar"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.actionB, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          className="grid h-12 w-12 place-items-center rounded-full border border-white/[0.16] bg-[#191923] text-xs font-bold text-[#D8D8E0] active:bg-white/20"
        >
          B
        </button>
        <button
          type="button"
          aria-label="Botão A ou Pular e Atirar"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.actionA, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          className="grid h-14 w-14 place-items-center rounded-full bg-[#C83249] text-sm font-bold text-white shadow-lg active:bg-[#E05267]"
        >
          A
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="overflow-hidden rounded-b-xl bg-[#08080C]">
        {/* Arcade Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101018]/90 px-3 py-2 backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#C83249]/20 px-2 py-0.5 font-semibold text-[#E05267]">
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>{dimensionTag}</span>
            </span>
            <span className="hidden text-[11px] text-[#9693A0] sm:inline">
              Toque na tela para jogar ou ative o controle
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setResetSeed((s) => s + 1)}
              aria-label="Reiniciar jogo"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191923] px-2 text-[11px] font-medium text-[#D8D8E0] transition-colors hover:bg-white/[0.08] hover:text-[#F3F2F4]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={() => setTouchPadOpen((v) => !v)}
              aria-pressed={touchPadOpen}
              aria-label="Alternar controle touch"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                touchPadOpen
                  ? 'border-[#C83249]/60 bg-[#C83249]/20 text-[#F3F2F4]'
                  : 'border-white/[0.1] bg-[#191923] text-[#D8D8E0] hover:bg-white/[0.08]'
              }`}
            >
              <Smartphone className="h-3 w-3 text-[#E05267]" />
              <span>Touch</span>
            </button>

            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Abrir jogo em tela cheia"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#C83249] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#D84158]"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Tela Cheia</span>
            </button>

            {onShowCode && (
              <button
                type="button"
                onClick={onShowCode}
                aria-label="Ver código do jogo"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191923] px-2 text-[11px] font-medium text-[#D8D8E0] transition-colors hover:bg-white/[0.08]"
              >
                <Code2 className="h-3 w-3" />
                <span>Código</span>
              </button>
            )}
          </div>
        </div>

        {/* Adaptive Live Game Viewport (never overflows mobile height) */}
        <div
          className={`relative w-full bg-black ${
            compact ? 'h-[260px]' : 'h-[min(60dvh,430px)] min-h-[280px]'
          }`}
        >
          <iframe
            key={`inline-${resetSeed}`}
            ref={iframeRef}
            title={`LOID Arcade · ${filename}`}
            sandbox="allow-scripts allow-pointer-lock"
            srcDoc={bridgedHtml}
            className="h-full w-full border-0 bg-black"
          />
        </div>

        {touchPadOpen && renderTouchGamepad()}
      </div>

      {/* Fullscreen Theater Mode (portaled to body so glass ancestors never clip) */}
      {fullscreen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Jogando ${filename}`}
                className="fixed inset-0 z-[70] flex flex-col bg-[#08080C]"
              >
          <div className="loid-glass flex items-center justify-between gap-2 px-3 py-2 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <Gamepad2 className="h-4 w-4 shrink-0 text-[#E05267]" />
              <span className="truncate text-xs font-semibold text-[#F3F2F4] sm:text-sm">
                {filename}
              </span>
              <span className="rounded bg-[#C83249]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E05267]">
                {dimensionTag}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setResetSeed((s) => s + 1)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/[0.12] bg-[#191923] px-2.5 text-xs font-medium text-[#F3F2F4]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reiniciar</span>
              </button>
              <button
                type="button"
                onClick={() => setTouchPadOpen((v) => !v)}
                className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                  touchPadOpen
                    ? 'border-[#C83249] bg-[#C83249]/20 text-white'
                    : 'border-white/[0.12] bg-[#191923] text-[#D8D8E0]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Controle</span>
              </button>
              {onDownload && (
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/[0.12] bg-[#191923] px-2.5 text-xs font-medium text-[#F3F2F4]"
                >
                  <Download className="h-3.5 w-3.5 text-[#E05267]" />
                  <span className="hidden sm:inline">Baixar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Sair da tela cheia"
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#C83249] px-3 text-xs font-semibold text-white hover:bg-[#D84158]"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Fechar</span>
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 bg-black">
            <iframe
              key={`modal-${resetSeed}`}
              ref={modalIframeRef}
              title={`LOID Arcade Tela Cheia · ${filename}`}
              sandbox="allow-scripts allow-pointer-lock"
              srcDoc={bridgedHtml}
              className="h-full w-full border-0 bg-black"
            />
          </div>

          {touchPadOpen && renderTouchGamepad()}
              </div>,
              document.body
            )
          : null)}
    </>
  );
}
