import {
  ArrowUpRight,
  Code2,
  Compass,
  FileSearch,
  Film,
  Mic,
  Music,
} from 'lucide-react';

interface WelcomeScreenProps {
  userName?: string;
  totalCatalogEndpoints?: number;
  onSelectPrompt: (prompt: string) => void;
  onTriggerFileOrImage: () => void;
  onOpenVoiceMode: () => void;
  onOpenApiHub: () => void;
  onOpenFileWorkspace: () => void;
}

const STARTER_CARDS = [
  {
    id: 'music',
    title: 'Baixar música do YouTube',
    subtitle: 'Peça qualquer música pelo nome para ouvir na hora e baixar o MP3 direto.',
    prompt: '/musica Imagine Dragons - Believer',
    icon: Music,
    accent: 'text-[#ff7b88] bg-[#f04455]/15',
    action: 'prompt' as const,
  },
  {
    id: 'video',
    title: 'Criar vídeos & imagens IA',
    subtitle: 'Gere vídeos com Veo 3 / Wan 2.2 (/video) ou artes em alta definição (/imagem).',
    prompt: '/video uma galáxia vermelha girando sobre uma cidade futurista cyberpunk',
    icon: Film,
    accent: 'text-[#ff7b88] bg-[#f04455]/15',
    action: 'prompt' as const,
  },
  {
    id: 'vision',
    title: 'Visão real & arquivos',
    subtitle: 'Envie fotos para reconhecer objetos, símbolos e letras ou crie e edite arquivos.',
    prompt: '',
    icon: FileSearch,
    accent: 'text-slate-100 bg-white/[0.08]',
    action: 'upload' as const,
  },
  {
    id: 'files',
    title: 'Criar & editar arquivos',
    subtitle: 'Crie código, HTML com preview ao vivo, scripts e edite direto com o LOID.',
    prompt: '',
    icon: Code2,
    accent: 'text-slate-100 bg-white/[0.08]',
    action: 'files' as const,
  },
];

const QUICK_COMMANDS = [
  { label: '/musica Believer', prompt: '/musica Believer Imagine Dragons' },
  { label: '/imagem samurais neon', prompt: '/imagem samurai futurista em Tóquio neon vermelho' },
  { label: '/clima São Paulo', prompt: '/clima São Paulo' },
  { label: '/ajuda comandos', prompt: '/ajuda' },
];

export function WelcomeScreen({
  userName,
  totalCatalogEndpoints,
  onSelectPrompt,
  onTriggerFileOrImage,
  onOpenVoiceMode,
  onOpenApiHub,
  onOpenFileWorkspace,
}: WelcomeScreenProps) {
  const cleanName = userName?.trim();

  return (
    <div className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center px-4 py-5 text-center sm:py-8 loid-animate-in">
      {/* Entry logo ONLY on Welcome Screen — original galaxy artwork hue-shifted cleanly to crimson red */}
      <div className="relative mb-3 sm:mb-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full bg-[#e6243e]/18 blur-3xl"
        />
        <img
          src="/assets/aistudio/LOID_02_Galaxia_Roxa_0d4e9734.png"
          alt="LOID IA"
          style={{
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
            maskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
          }}
          className="loid-entry-logo-red relative h-36 w-auto object-contain mix-blend-screen sm:h-48"
        />
      </div>

      <p className="mb-1 text-[10px] font-semibold tracking-[0.18em] text-[#a89ca4] sm:text-xs">
        WORKSPACE MULTIMODAL · OMEGATECH &amp; OBITOTECH
      </p>

      <h1 className="max-w-2xl text-balance text-2xl font-bold tracking-tight text-white sm:text-4xl">
        {cleanName ? (
          <>
            Olá, <span className="text-[#f04455]">{cleanName}</span>. O que vamos criar hoje?
          </>
        ) : (
          <>
            Crie, enxergue e explore{' '}
            <span className="text-[#f04455]">sem limites.</span>
          </>
        )}
      </h1>

      <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#a29dab] sm:mt-2.5 sm:text-[15px]">
        Visão computacional real, músicas diretas do YouTube em MP3, geração de vídeos e artes, editor de arquivos, voz masculina natural e {totalCatalogEndpoints ? `${totalCatalogEndpoints}` : '590+'} APIs integradas.
      </p>

      <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:mt-7 sm:grid-cols-2 sm:gap-3">
        {STARTER_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                if (card.action === 'upload') {
                  onTriggerFileOrImage();
                } else if (card.action === 'files') {
                  onOpenFileWorkspace();
                } else {
                  onSelectPrompt(card.prompt);
                }
              }}
              className="group flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-[#101017]/90 p-3.5 text-left transition-all duration-150 hover:border-[#f04455]/45 hover:bg-[#16141e] hover:shadow-[0_12px_30px_rgba(240,68,85,0.08)] focus-visible:outline-2 focus-visible:outline-[#f04455] sm:gap-3.5 sm:p-4"
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#f5f3f8]">
                  {card.title}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[#8f8b99]">
                  {card.subtitle}
                </span>
              </span>
              <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-[#6e6a77] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#f04455]" />
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd.label}
            type="button"
            onClick={() => onSelectPrompt(cmd.prompt)}
            className="inline-flex h-8 items-center rounded-xl border border-white/[0.09] bg-[#111118] px-2.5 text-xs font-medium text-[#b9b4c4] transition-colors hover:border-[#f04455]/35 hover:bg-white/[0.06] hover:text-white"
          >
            {cmd.label}
          </button>
        ))}

        <button
          type="button"
          onClick={onOpenApiHub}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#13131b] px-2.5 text-xs font-medium text-[#e4e0ec] transition-colors hover:border-[#f04455]/40 hover:bg-white/[0.07]"
        >
          <Compass className="h-3.5 w-3.5 text-[#ff6f7d]" />
          <span>{totalCatalogEndpoints ?? '590+'} APIs</span>
        </button>

        <button
          type="button"
          onClick={onOpenVoiceMode}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#f04455]/35 bg-[#f04455]/12 px-2.5 text-xs font-semibold text-[#ffd6da] transition-colors hover:bg-[#f04455]/22"
        >
          <Mic className="h-3.5 w-3.5 text-[#ff6f7d]" />
          <span>Voz</span>
        </button>
      </div>
    </div>
  );
}
