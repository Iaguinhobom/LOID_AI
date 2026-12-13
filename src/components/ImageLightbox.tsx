import { Download, X } from 'lucide-react';
import type { LightboxImage } from '../types/chat';

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visualização de ${image.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 p-4 backdrop-blur-sm"
    >
      <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-4">
        <span className="truncate text-sm font-medium text-[#F3F2F4]">{image.name}</span>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={image.src}
            download={image.name}
            aria-label={`Baixar ${image.name}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#101017] px-3 text-xs font-medium text-[#F3F2F4] hover:bg-[#191923]"
          >
            <Download className="h-4 w-4 text-[#E05267]" />
            <span>Baixar</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização"
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.12] bg-[#101017] text-[#F3F2F4] hover:bg-[#191923]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <img
        src={image.src}
        alt={image.name}
        referrerPolicy="no-referrer"
        className="max-h-[82dvh] max-w-full rounded-xl border border-white/[0.1] object-contain shadow-2xl"
      />
    </div>
  );
}
