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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
    >
      <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-4">
        <span className="truncate text-sm font-medium text-[#e6e3ec]">{image.name}</span>
        <div className="flex items-center gap-2">
          <a
            href={image.src}
            download={image.name}
            aria-label={`Baixar ${image.name}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.08] px-3 text-xs font-medium text-white hover:bg-white/[0.15]"
          >
            <Download className="h-4 w-4" />
            <span>Baixar</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização"
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.14] bg-white/[0.08] text-white hover:bg-white/[0.15]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <img
        src={image.src}
        alt={image.name}
        className="max-h-[82dvh] max-w-full rounded-xl border border-white/[0.12] object-contain shadow-2xl"
      />
    </div>
  );
}
