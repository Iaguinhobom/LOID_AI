import type { ChatImageAttachment } from '../types/chat';
import { dataUrlToAttachment, validateImageFileMeta } from './chatLogic';

const MAX_DIMENSION = 1080;
const JPEG_QUALITY = 0.84;

export async function optimizeImageFile(
  file: File,
  currentCount: number
): Promise<{ ok: true; attachment: ChatImageAttachment } | { ok: false; error: string }> {
  const check = validateImageFileMeta(
    { name: file.name, type: file.type, size: file.size },
    currentCount
  );
  if (!check.ok) return check;

  if (file.type === 'image/gif') {
    const dataUrl = await readFileAsDataUrl(file);
    const attachment = dataUrlToAttachment(dataUrl, {
      name: file.name,
      sizeBytes: file.size,
      visualSummary: 'GIF animado',
    });
    if (!attachment) {
      return { ok: false, error: `Não foi possível ler a imagem "${file.name}".` };
    }
    return { ok: true, attachment: { ...attachment, ocrStatus: 'reading' } };
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  try {
    const img = await loadImage(rawDataUrl);
    const { width, height } = computeTargetSize(img.naturalWidth, img.naturalHeight, MAX_DIMENSION);
    const visualSummary = analyzeCanvasVisualProfile(img, width, height);

    const needsResize =
      width !== img.naturalWidth ||
      height !== img.naturalHeight ||
      file.size > 1.8 * 1024 * 1024;

    if (!needsResize) {
      const attachment = dataUrlToAttachment(rawDataUrl, {
        name: file.name,
        width: img.naturalWidth,
        height: img.naturalHeight,
        sizeBytes: file.size,
        visualSummary,
      });
      if (attachment) return { ok: true, attachment: { ...attachment, ocrStatus: 'reading' } };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const fallback = dataUrlToAttachment(rawDataUrl, {
        name: file.name,
        width: img.naturalWidth,
        height: img.naturalHeight,
        sizeBytes: file.size,
        visualSummary,
      });
      return fallback
        ? { ok: true, attachment: { ...fallback, ocrStatus: 'reading' } }
        : { ok: false, error: 'Falha ao processar a imagem.' };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const optimizedUrl =
      outputMime === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', JPEG_QUALITY);

    const approxBytes = Math.round((optimizedUrl.length * 3) / 4);
    const attachment = dataUrlToAttachment(optimizedUrl, {
      name: file.name,
      width,
      height,
      sizeBytes: approxBytes,
      visualSummary,
    });

    if (!attachment) {
      return { ok: false, error: `Não foi possível converter "${file.name}".` };
    }
    return { ok: true, attachment: { ...attachment, ocrStatus: 'reading' } };
  } catch {
    return { ok: false, error: `Não foi possível carregar a imagem "${file.name}".` };
  }
}

export async function runImageOcr(previewUrl: string): Promise<string> {
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await Promise.race([
      createWorker('por+eng'),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 12000)),
    ]);
    try {
      const result = await Promise.race([
        worker.recognize(previewUrl),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 15000)),
      ]);
      const cleaned = (result?.data?.text || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      return cleaned;
    } finally {
      await worker.terminate().catch(() => {});
    }
  } catch {
    return '';
  }
}

function analyzeCanvasVisualProfile(img: HTMLImageElement, width: number, height: number): string {
  try {
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 48;
    sampleCanvas.height = 48;
    const ctx = sampleCanvas.getContext('2d');
    if (!ctx) return `orientação ${width > height ? 'paisagem' : height > width ? 'retrato' : 'quadrada'}`;
    ctx.drawImage(img, 0, 0, 48, 48);
    const pixels = ctx.getImageData(0, 0, 48, 48).data;
    let totalLum = 0;
    const colorBuckets = new Map<string, number>();
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      totalLum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const qr = Math.round(r / 32) * 32;
      const qg = Math.round(g / 32) * 32;
      const qb = Math.round(b / 32) * 32;
      const hex = `#${[qr, qg, qb].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
      colorBuckets.set(hex, (colorBuckets.get(hex) || 0) + 1);
    }
    const avgLum = totalLum / (pixels.length / 4);
    const topColors = [...colorBuckets.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([hex]) => hex);
    const theme = avgLum < 85 ? 'fundo escuro' : avgLum > 175 ? 'fundo claro' : 'contraste médio';
    const orient = width > height ? 'paisagem' : height > width ? 'retrato' : 'quadrada';
    return `${orient}, ${theme}, cores predominantes ${topColors.join(', ')}`;
  } catch {
    return `orientação ${width > height ? 'paisagem' : height > width ? 'retrato' : 'quadrada'}`;
  }
}

function computeTargetSize(srcW: number, srcH: number, maxDim: number) {
  if (srcW <= maxDim && srcH <= maxDim) {
    return { width: srcW, height: srcH };
  }
  const ratio = srcW > srcH ? maxDim / srcW : maxDim / srcH;
  return {
    width: Math.max(1, Math.round(srcW * ratio)),
    height: Math.max(1, Math.round(srcH * ratio)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Erro ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Erro ao decodificar imagem'));
    img.src = src;
  });
}
