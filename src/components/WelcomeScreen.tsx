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
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { LoidModelOption } from '../types/chat';
import { getGreetingForHour } from '../utils/chatLogic';

interface WelcomeScreenProps {
  userName?: string;
  activeProjectName?: string;
  totalCatalogEndpoints?: number;
  models?: LoidModelOption[];
  selectedModelId?: string;
  onSelectModel?: (modelId: string) => void;
  onSelectPrompt: (prompt: string) => void;
  onSendDirectPrompt: (prompt: string) => void;
  onOpenApiHub: () => void;
  onOpenVoiceMode?: () => void;
  onOpenTerminal?: () => void;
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
    prompt: 'pesquisa o filme Avatar',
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
  models = [],
  selectedModelId,
  onSelectModel,
  onSelectPrompt,
  onSendDirectPrompt,
  onOpenApiHub,
  onOpenVoiceMode,
  onOpenTerminal,
}: WelcomeScreenProps) {
  const cleanName = userName?.trim();
  const greeting = getGreetingForHour();
  const featuredModels = models.slice(0, 6);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parent = rootRef.current?.parentElement;
    if (parent && parent.scrollTop > 0) {
      parent.scrollTop = 0;
    }
  }, []);

  return (
    <div
      ref={rootRef}
      className="mx-auto mt-1 flex w-full max-w-3xl flex-col items-center px-3.5 pt-2 pb-7 text-center sm:my-auto sm:px-6 sm:py-4 loid-animate-in"
    >
      {/* Full-proportion LOID Galaxy centerpiece matching reference screenshot + smooth cosmic orbital aura */}
      <div className="relative mb-1.5 flex items-center justify-center sm:mb-3">
        {/* Ambient nebula glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-36 w-36 rounded-full bg-[#C83249]/20 blur-3xl sm:h-56 sm:w-56"
        />

        {/* Rotating cosmic ring halo behind the crisp emblem */}
        <svg
          aria-hidden="true"
          viewBox="0 0 260 260"
          className="loid-galaxy-orbit-cw pointer-events-none absolute h-40 w-40 opacity-75 sm:h-64 sm:w-64"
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
          className="loid-galaxy-orbit-ccw pointer-events-none absolute h-36 w-36 opacity-55 sm:h-56 sm:w-56"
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

        {/* Original LOID Galaxy artwork at full reference proportion, feathered edge + screen blend so zero box edges show */}
        <img
          src="/assets/aistudio/LOID_02_Galaxia_Roxa_0d4e9734.png"
          alt="LOID AI"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 68% 66% at 50% 50%, #000 56%, rgba(0,0,0,0.4) 80%, transparent 98%)',
            maskImage:
              'radial-gradient(ellipse 68% 66% at 50% 50%, #000 56%, rgba(0,0,0,0.4) 80%, transparent 98%)',
          }}
          className="loid-galaxy-animated loid-entry-logo-red pointer-events-none relative h-36 w-44 select-none object-contain mix-blend-lighten sm:h-56 sm:w-64"
        />
      </div>

      {activeProjectName && (
        <p className="mb-1 text-xs font-medium text-[#E05267]">
          Projeto ativo · {activeProjectName}
        </p>
      )}

      <h1 className="max-w-xl text-balance text-[22px] font-bold tracking-tight text-[#F3F2F4] sm:text-[30px] sm:leading-tight">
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

      <p className="mt-1 max-w-lg text-xs leading-relaxed text-[#9693A0] sm:text-[13.5px]">
        Crie sites publicados no domínio do LOID, jogos 2D/3D/Pixel Art, filmes em streaming, músicas e imagens em segundos.
      </p>

      {/* Primary Task Suggestions — Fluid Glass cards */}
      <div className="mt-2.5 grid w-full grid-cols-1 gap-1.5 sm:mt-3.5 sm:grid-cols-2 sm:gap-2.5">
        {NATURAL_SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              onDoubleClick={() => onSendDirectPrompt(item.prompt)}
              className="loid-glass group flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C83249]/50 focus-visible:outline-2 focus-visible:outline-[#C83249] sm:min-h-[54px] sm:px-3.5 sm:py-2.5"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/[0.1] bg-[#191923]/80 text-[#E05267] transition-colors group-hover:border-[#C83249]/40 group-hover:bg-[#C83249]/15 sm:h-9 sm:w-9">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-xs font-semibold text-[#F3F2F4]">
                  {item.label}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-[#9693A0]">
                  {item.detail}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick Tools Bar */}
      <div className="mt-2.5 flex w-full flex-wrap items-center justify-center gap-1.5 sm:mt-3 sm:gap-2">
        {onOpenTerminal && (
          <button
            type="button"
            onClick={onOpenTerminal}
            className="loid-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3F2F4] transition-all hover:border-[#C83249]/50"
          >
            <TerminalSquare className="h-3.5 w-3.5 text-[#E05267]" />
            <span>LOID Studios</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectPrompt('cria uma imagem de um guerreiro galáctico vermelho neon')}
          className="loid-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#D8D8E0] transition-all hover:border-[#C83249]/45 hover:text-[#F3F2F4]"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#E05267]" />
          <span>Nano Banana</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('cria um jogo 3D com Three.js de corrida espacial futurista')}
          className="loid-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#D8D8E0] transition-all hover:border-[#C83249]/45 hover:text-[#F3F2F4]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
          <span>Jogo 3D</span>
        </button>

        {onOpenVoiceMode && (
          <button
            type="button"
            onClick={onOpenVoiceMode}
            className="loid-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#D8D8E0] transition-all hover:border-[#C83249]/45 hover:text-[#F3F2F4]"
          >
            <Mic className="h-3.5 w-3.5 text-[#E05267]" />
            <span>Voz</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenApiHub}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C83249]/40 bg-[#C83249]/16 px-3 text-xs font-semibold text-[#F3F2F4] backdrop-blur-md transition-colors hover:bg-[#C83249]/28"
        >
          <Compass className="h-3.5 w-3.5 text-[#E05267]" />
          <span className="tabular-nums">
            {totalCatalogEndpoints ? `${totalCatalogEndpoints} APIs` : 'Central de APIs'}
          </span>
        </button>
      </div>

      {/* Available Models Showcase */}
      {featuredModels.length > 0 && onSelectModel && (
        <div className="mt-4 w-full border-t border-white/[0.08] pt-3 text-left">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#D8D8E0]">Modelos disponíveis</h2>
            <span className="text-[11px] tabular-nums text-[#9693A0]">
              {models.length} motores ativos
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
                  className={`flex min-w-[205px] shrink-0 snap-start flex-col justify-between rounded-xl px-3 py-2 text-left transition-all sm:min-w-0 ${
                    active
                      ? 'loid-glass-elevated border-[#C83249]/65'
                      : 'loid-glass hover:border-white/[0.18]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                        {m.name}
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
