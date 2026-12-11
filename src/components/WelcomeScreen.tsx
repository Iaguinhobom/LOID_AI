import { Compass, Film, ImagePlus, Music, Sparkles } from 'lucide-react';
import { getGreetingForHour } from '../utils/chatLogic';

interface WelcomeScreenProps {
  userName?: string;
  activeProjectName?: string;
  totalCatalogEndpoints?: number;
  onSelectPrompt: (prompt: string) => void;
  onSendDirectPrompt: (prompt: string) => void;
  onOpenApiHub: () => void;
}

const NATURAL_SUGGESTIONS = [
  {
    id: 'movie',
    label: 'Pesquisar filme MP4',
    prompt: 'pesquisa o filme Avatar e me entrega em mp4',
    icon: Film,
  },
  {
    id: 'music',
    label: 'Baixar música MP3',
    prompt: 'me dá a música Believer Imagine Dragons',
    icon: Music,
  },
  {
    id: 'image',
    label: 'Arte com Nano Banana',
    prompt: 'cria uma imagem de um guerreiro galáctico vermelho neon',
    icon: ImagePlus,
  },
  {
    id: 'video',
    label: 'Gerar vídeo Veo',
    prompt: 'gera um vídeo de uma galáxia vermelha girando no espaço',
    icon: Sparkles,
  },
];

export function WelcomeScreen({
  userName,
  activeProjectName,
  totalCatalogEndpoints,
  onSelectPrompt,
  onSendDirectPrompt,
  onOpenApiHub,
}: WelcomeScreenProps) {
  const cleanName = userName?.trim();
  const greeting = getGreetingForHour();

  return (
    <div className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center px-4 py-6 text-center sm:py-10 loid-animate-in">
      {/* Animated Crimson Entry Galaxy — keeps original artwork unchanged with smooth GPU motion */}
      <div className="relative mb-5 flex items-center justify-center sm:mb-6">
        <div
          aria-hidden="true"
          className="loid-nebula-glow pointer-events-none absolute h-44 w-44 rounded-full bg-[#e6243e]/22 blur-3xl sm:h-52 sm:w-52"
        />
        <div
          aria-hidden="true"
          className="loid-orbit-ring pointer-events-none absolute h-44 w-44 rounded-full border border-dashed border-[#f04455]/20 sm:h-56 sm:w-56"
        />
        <img
          src="/assets/aistudio/LOID_02_Galaxia_Roxa_0d4e9734.png"
          alt="LOID IA"
          style={{
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
            maskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
          }}
          className="loid-entry-logo-red loid-galaxy-animated relative h-36 w-auto object-contain mix-blend-screen sm:h-46"
        />
      </div>

      {activeProjectName && (
        <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-[#ff7c89]">
          PROJETO ATIVO · {activeProjectName.toUpperCase()}
        </p>
      )}

      <h1 className="max-w-xl text-balance text-2xl font-bold tracking-tight text-white sm:text-4xl">
        {cleanName ? (
          <>
            {greeting}, <span className="text-[#f04455]">{cleanName}</span>
          </>
        ) : (
          <>
            {greeting}. <span className="text-[#f04455]">LOID AI</span> pronto.
          </>
        )}
      </h1>

      <p className="mt-2 max-w-md text-xs leading-relaxed text-[#9591a0] sm:text-sm">
        Peça filmes em MP4 por nome, músicas do YouTube, imagens com Nano Banana, vídeos com Veo ou envie fotos e arquivos naturalmente.
      </p>

      {/* Clean Claude-inspired starter prompt strip */}
      <div className="mt-6 flex w-full max-w-xl flex-wrap items-center justify-center gap-2">
        {NATURAL_SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              onDoubleClick={() => onSendDirectPrompt(item.prompt)}
              className="inline-flex h-10 items-center gap-2 rounded-2xl border border-white/[0.09] bg-[#12121a]/90 px-3.5 text-xs font-medium text-[#ddd9e6] transition-all hover:border-[#f04455]/45 hover:bg-[#19151d] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f04455]"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-[#ff7381]" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenApiHub}
          className="inline-flex h-10 items-center gap-2 rounded-2xl border border-[#f04455]/30 bg-[#f04455]/10 px-3.5 text-xs font-medium text-[#ffd8dc] transition-colors hover:bg-[#f04455]/20 focus-visible:outline-2 focus-visible:outline-[#f04455]"
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-[#ff7381]" />
          <span>{totalCatalogEndpoints ? `${totalCatalogEndpoints} APIs` : '590+ APIs'}</span>
        </button>
      </div>
    </div>
  );
}
