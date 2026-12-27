import {
  Compass,
  Eye,
  FileText,
  Film,
  Gamepad2,
  Globe,
  ImagePlus,
  Mic,
  Music,
  PlugZap,
  Sparkles,
  TerminalSquare,
  Video,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { LoidModelOption } from '../types/chat';
import { getGreetingForHour } from '../utils/chatLogic';

interface WelcomeScreenProps {
  userName?: string;
  activeProjectName?: string;
  totalCatalogEndpoints?: number;
  activeConnectorsCount?: number;
  models?: LoidModelOption[];
  selectedModelId?: string;
  onSelectModel?: (modelId: string) => void;
  onSelectPrompt: (prompt: string) => void;
  onSendDirectPrompt: (prompt: string) => void;
  onOpenApiHub: () => void;
  onOpenConnectors?: () => void;
  onOpenVoiceMode?: () => void;
  onOpenTerminal?: () => void;
  onOpenSoraStudio?: () => void;
}

const NATURAL_SUGGESTIONS = [
  {
    id: 'website-builder',
    label: 'Criar site completo + domínio LOID',
    detail: 'Busca imagens no Google API e publica ao vivo em /s/',
    prompt: 'cria um site moderno de cafeteria artesanal com galeria de imagens e cardápio interativo',
    icon: Globe,
  },
  {
    id: 'game-3d',
    label: 'Criar jogo 2D, 3D ou Pixel Art',
    detail: 'Texturas via API e jogabilidade fluida no celular e PC',
    prompt: 'cria um jogo 2D arcade de nave espacial com chefes e partículas',
    icon: Gamepad2,
  },
  {
    id: 'movie',
    label: 'Assistir filmes & séries ao vivo',
    detail: 'Player direto com servidores de streaming estáveis',
    prompt: 'pesquisa o filme Moana',
    icon: Film,
  },
  {
    id: 'music-image',
    label: 'Músicas MP3 & Imagens Nano Banana',
    detail: 'Download direto em MP3 ou geração artística em alta resolução',
    prompt: 'me dá a música Believer Imagine Dragons',
    icon: Music,
  },
];

export function WelcomeScreen({
  userName,
  activeProjectName,
  totalCatalogEndpoints,
  activeConnectorsCount = 0,
  models = [],
  selectedModelId,
  onSelectModel,
  onSelectPrompt,
  onSendDirectPrompt,
  onOpenApiHub,
  onOpenConnectors,
  onOpenVoiceMode,
  onOpenTerminal,
  onOpenSoraStudio,
}: WelcomeScreenProps) {
  const cleanName = userName?.trim();
  const greeting = getGreetingForHour();
  const sortedModels = [...models].sort((a, b) => {
    const rank = (av?: string) =>
      av === 'verified' ? 0 : av === 'configured' ? 1 : av === 'degraded' ? 2 : av === 'unverified' ? 3 : 4;
    return rank(a.availability) - rank(b.availability);
  });
  const featuredModels = sortedModels.slice(0, 6);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const galaxyStageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parent = rootRef.current?.parentElement;
    if (parent && parent.scrollTop > 0) {
      parent.scrollTop = 0;
    }
  }, []);

  useEffect(() => {
    const stage = galaxyStageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        stage.dataset.paused = isVisible ? 'false' : 'true';
      },
      { threshold: 0.05 }
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={rootRef}
      className="mx-auto flex w-full max-w-3xl flex-col loid-welcome items-center px-3.5 pt-2 pb-5 text-center sm:my-auto sm:px-6 sm:py-4 loid-animate-in"
    >
      {/* Seamless RGBA LOID Galaxy centerpiece — true alpha PNG blends directly into obsidian canvas */}
      <div
        ref={galaxyStageRef}
        data-paused="false"
        className="loid-galaxy-stage relative mb-1 flex items-center justify-center sm:mb-2.5"
      >
        {/* Soft crimson nebula aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-28 w-28 rounded-full bg-[#C83249]/18 blur-2xl sm:h-48 sm:w-48 sm:blur-3xl"
        />

        {/* Rotating cosmic ring halo behind emblem */}
        <svg
          aria-hidden="true"
          viewBox="0 0 260 260"
          className="loid-galaxy-orbit-cw pointer-events-none absolute h-32 w-32 opacity-70 sm:h-56 sm:w-56"
        >
          <defs>
            <linearGradient id="loidOrbitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E05267" stopOpacity="0.6" />
              <stop offset="50%" stopColor="#F3F2F4" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#C83249" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle
            cx="130"
            cy="130"
            r="114"
            fill="none"
            stroke="url(#loidOrbitGrad)"
            strokeWidth="1.2"
            strokeDasharray="4 6"
          />
          <circle cx="244" cy="130" r="2.6" fill="#E05267" />
          <circle cx="48" cy="48" r="1.8" fill="#F3F2F4" opacity="0.85" />
        </svg>

        {/* Counter-rotating inner orbital shimmer */}
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="loid-galaxy-orbit-ccw pointer-events-none absolute h-28 w-28 opacity-50 sm:h-48 sm:w-48"
        >
          <ellipse
            cx="120"
            cy="120"
            rx="102"
            ry="58"
            transform="rotate(-24 120 120)"
            fill="none"
            stroke="rgba(224,82,103,0.45)"
            strokeWidth="1"
            strokeDasharray="16 14"
          />
          <circle cx="28" cy="152" r="2" fill="#E05267" />
        </svg>

        {/* Native transparent RGBA WebP/PNG with high-priority LCP preload */}
        <picture>
          <source
            type="image/webp"
            srcSet="/assets/loid-galaxy-320.webp 320w, /assets/loid-galaxy.webp 625w"
            sizes="(max-width: 640px) 144px, 240px"
          />
          <img
            src="/assets/loid-galaxy.png"
            alt="LOID AI"
            width={625}
            height={450}
            loading="eager"
            decoding="sync"
            fetchPriority="high"
            className="loid-galaxy-animated pointer-events-none relative h-28 w-36 select-none object-contain drop-shadow-[0_6px_22px_rgba(200,50,73,0.22)] sm:h-48 sm:w-60"
          />
        </picture>
      </div>

      {activeProjectName && (
        <p className="mb-1 text-xs font-medium text-[#E05267]">
          Projeto ativo · {activeProjectName}
        </p>
      )}

      <h1 className="loid-greeting max-w-xl text-balance text-[20px] font-bold tracking-tight text-[#F3F2F4] sm:text-[29px] sm:leading-tight">
        {cleanName ? (
          <>
            {greeting}, <span className="text-[#E05267]">{cleanName}</span>
          </>
        ) : (
          <>
            {greeting}. <span className="text-[#E05267]">LOID AI</span> pronto.
          </>
        )}
      </h1>

      <p className="mt-1 max-w-lg text-[11.5px] leading-relaxed text-[#9693A0] sm:text-[13.5px]">
        Crie sites no domínio LOID, jogos 2D/3D/Pixel Art, filmes em streaming, músicas, imagens e conecte seus apps.
      </p>

      {/* Primary Task Suggestions — Lightweight Liquid Glass cards */}
      <div className="loid-stagger mt-4 grid w-full grid-cols-2 gap-2.5">
        {NATURAL_SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              onDoubleClick={() => onSendDirectPrompt(item.prompt)}
              className="loid-liquid-btn loid-tile group flex min-h-[96px] w-full flex-col items-start gap-2 rounded-3xl p-3.5 text-left hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#C83249] sm:min-h-[104px]"
            >
              <span className="loid-glass-card grid loid-tile-icon h-10 w-10 shrink-0 place-items-center rounded-2xl text-[#E05267]">
                <Icon className="h-4 w-4" />
              </span>
              <span className="w-full min-w-0 text-left">
                <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#F3F2F4]">
                  {item.label}
                </span>
                <span className="mt-1 hidden text-[11px] leading-snug text-[#9693A0] sm:block">
                  {item.detail}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick Tools Bar — Liquid Glass */}
      <div className="loid-chips -mx-3.5 mt-3 flex w-[calc(100%+1.75rem)] items-center gap-2 overflow-x-auto px-3.5 py-1 sm:mx-0 sm:w-full sm:flex-wrap sm:justify-center sm:px-0">
        {onOpenTerminal && (
          <button
            type="button"
            onClick={onOpenTerminal}
            className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-[#F3F2F4]"
          >
            <TerminalSquare className="h-3.5 w-3.5 text-[#E05267]" />
            <span>LOID Studios</span>
          </button>
        )}

        {onOpenConnectors && (
          <button
            type="button"
            onClick={onOpenConnectors}
            className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-[#F3F2F4]"
          >
            <PlugZap className="h-3.5 w-3.5 text-[#E05267]" />
            <span>Conectores{activeConnectorsCount > 0 ? ` (${activeConnectorsCount})` : ''}</span>
          </button>
        )}

        {onOpenSoraStudio && (
          <button
            type="button"
            onClick={onOpenSoraStudio}
            className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-[#F3F2F4]"
          >
            <Video className="h-3.5 w-3.5 text-[#E05267]" />
            <span>Vídeo Sora AI</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectPrompt('cria uma imagem de um guerreiro galáctico vermelho neon')}
          className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4]"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#E05267]" />
          <span>Imagem IA</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('cria um jogo 3D com Three.js de corrida espacial futurista')}
          className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
          <span>Jogo 3D</span>
        </button>

        {onOpenVoiceMode && (
          <button
            type="button"
            onClick={onOpenVoiceMode}
            className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4]"
          >
            <Mic className="h-3.5 w-3.5 text-[#E05267]" />
            <span>Voz</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenApiHub}
          className="loid-liquid-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold text-[#F3F2F4]"
        >
          <Compass className="h-3.5 w-3.5 text-[#FFD2D9]" />
          <span className="tabular-nums">
            {totalCatalogEndpoints ? `${totalCatalogEndpoints} APIs` : 'Central de APIs'}
          </span>
        </button>
      </div>

      {/* Available Models Showcase */}
      {featuredModels.length > 0 && onSelectModel && (
        <div className="mt-3 hidden w-full border-t border-white/[0.08] pt-2.5 text-left sm:block">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#D8D8E0]">Modelos disponíveis</h2>
            <span className="text-[11px] tabular-nums text-[#9693A0]">
              {models.length} motores catalogados
            </span>
          </div>

          <div className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
            {featuredModels.map((m) => {
              const active = selectedModelId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectModel(m.id)}
                  className={`flex min-w-[205px] shrink-0 snap-start flex-col justify-between rounded-2xl px-3 py-2 text-left transition-all sm:min-w-0 ${
                    active
                      ? 'loid-liquid-accent border-[#C83249]/65'
                      : 'loid-liquid-btn'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {m.availability && (
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              m.availability === 'verified'
                                ? 'bg-emerald-400'
                                : m.availability === 'configured' || m.availability === 'unverified' || m.availability === 'probing'
                                  ? 'bg-sky-400/75'
                                  : m.availability === 'degraded'
                                    ? 'bg-amber-400'
                                    : 'bg-rose-400/75'
                            }`}
                          />
                        )}
                        <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                          {m.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#E05267]">
                        {m.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#9693A0]">
                      {m.providerLabel || m.model}
                    </p>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2.5 text-[11px] text-[#9693A0]">
                    {m.supportsVision && (
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3 text-[#D8D8E0]" />
                        <span>Visão</span>
                      </span>
                    )}
                    {m.supportsFileReading && (
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3 text-[#D8D8E0]" />
                        <span>Arquivos</span>
                      </span>
                    )}
                    {!m.supportsVision && !m.supportsFileReading && (
                      <span>Especializado</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
