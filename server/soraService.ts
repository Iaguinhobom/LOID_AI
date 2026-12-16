import { OBITOTECH_BASE_URL, OMEGATECH_BASE_URL } from './apisConfig';

export type SoraProviderKind = 'obitotech-sora' | 'obitotech-video' | 'omegatech-sora';
export type SoraJobStatus = 'processing' | 'completed' | 'failed';

/**
 * Stored ONLY server-side. Upstream `upstreamToken` and `upstreamJobId`
 * MUST NEVER be serialized or sent back to any browser response.
 */
export interface StoredSoraJob {
  loidTaskId: string;
  prompt: string;
  provider: SoraProviderKind;
  upstreamJobId: string;
  upstreamToken?: string;
  status: SoraJobStatus;
  rawVideoUrl?: string;
  originLabel: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * Sanitized client DTO — explicitly whitelisted fields with zero token leakage.
 */
export interface PublicSoraJob {
  loidTaskId: string;
  prompt: string;
  status: SoraJobStatus;
  originLabel: string;
  videoUrl?: string;
  downloadUrl?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SoraJobStore {
  get(loidTaskId: string): Promise<StoredSoraJob | null>;
  put(job: StoredSoraJob): Promise<void>;
  list(): Promise<StoredSoraJob[]>;
  delete?(loidTaskId: string): Promise<void>;
}

const memorySoraJobs = new Map<string, StoredSoraJob>();

export const memorySoraJobStore: SoraJobStore = {
  async get(loidTaskId: string) {
    return memorySoraJobs.get(loidTaskId) ?? null;
  },
  async put(job: StoredSoraJob) {
    memorySoraJobs.set(job.loidTaskId, job);
    // Keep memory bounded
    if (memorySoraJobs.size > 120) {
      const oldest = Array.from(memorySoraJobs.values()).sort((a, b) => a.createdAt - b.createdAt);
      for (const item of oldest.slice(0, memorySoraJobs.size - 100)) {
        memorySoraJobs.delete(item.loidTaskId);
      }
    }
  },
  async list() {
    return Array.from(memorySoraJobs.values()).sort((a, b) => b.createdAt - a.createdAt);
  },
  async delete(loidTaskId: string) {
    memorySoraJobs.delete(loidTaskId);
  },
};

function buildProxiedVideoUrls(rawUrl?: string, loidTaskId?: string): {
  videoUrl?: string;
  downloadUrl?: string;
} {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return {};
  const safeName = `loid-sora-${(loidTaskId || 'video').replace(/[^a-zA-Z0-9_-]/g, '')}.mp4`;
  return {
    videoUrl: `/api/media/proxy?url=${encodeURIComponent(rawUrl)}`,
    downloadUrl: `/api/media/proxy?url=${encodeURIComponent(rawUrl)}&download=1&filename=${encodeURIComponent(safeName)}`,
  };
}

export function toPublicSoraJob(job: StoredSoraJob): PublicSoraJob {
  const urls = job.status === 'completed' ? buildProxiedVideoUrls(job.rawVideoUrl, job.loidTaskId) : {};
  return {
    loidTaskId: job.loidTaskId,
    prompt: job.prompt,
    status: job.status,
    originLabel: job.originLabel,
    ...(urls.videoUrl ? { videoUrl: urls.videoUrl } : {}),
    ...(urls.downloadUrl ? { downloadUrl: urls.downloadUrl } : {}),
    ...(job.error ? { error: job.error } : {}),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

function extractVideoUrlFromPayload(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const obj = payload as Record<string, unknown>;
  const r = obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const d = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;

  const candidates = [
    r?.videoUrl,
    r?.video_url,
    r?.video,
    r?.url,
    r?.downloadUrl,
    r?.mp4,
    d?.videoUrl,
    d?.video_url,
    d?.video,
    d?.url,
    obj.videoUrl,
    obj.video_url,
    obj.video,
    obj.url,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c.trim())) {
      return c.trim();
    }
  }
  return undefined;
}

function normalizeUpstreamError(raw: unknown, statusCode: number): string {
  const s = typeof raw === 'string' ? raw : '';
  if (/<!doctype|<html|cloudflare|error code:\s*1000/i.test(s)) {
    return 'O provedor de vídeo está momentaneamente indisponível. Tente novamente em instantes.';
  }
  if (s.trim()) {
    return s.replace(/\b(?:omegatech|obitotech|devs\.surf)\b/gi, 'LOID').slice(0, 220);
  }
  return `Não foi possível processar o vídeo agora (código ${statusCode}).`;
}

export async function startSoraVideoGeneration(params: {
  prompt: string;
  mode?: 'sora' | 'video';
  store: SoraJobStore;
}): Promise<{ ok: true; job: PublicSoraJob } | { ok: false; status: number; error: string }> {
  const cleanPrompt = String(params.prompt || '').trim();
  if (cleanPrompt.length < 3) {
    return { ok: false, status: 400, error: 'Descreva a cena do vídeo com pelo menos 3 caracteres.' };
  }
  if (cleanPrompt.length > 900) {
    return { ok: false, status: 400, error: 'A descrição do vídeo deve ter no máximo 900 caracteres.' };
  }

  const now = Date.now();
  const loidTaskId = `sora_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const preferStandardVideo = params.mode === 'video';

  // 1. Primary path: ObitoTech /ai/sora (or /ai/video when explicitly requested)
  const primaryRoute = preferStandardVideo ? '/ai/video' : '/ai/sora';
  const secondaryRoute = preferStandardVideo ? '/ai/sora' : '/ai/video';

  for (const route of [primaryRoute, secondaryRoute]) {
    try {
      const target = new URL(`${OBITOTECH_BASE_URL}${route}`);
      target.searchParams.set('prompt', cleanPrompt);
      target.searchParams.set('wait', '0');

      const resp = await fetch(target.toString(), { signal: AbortSignal.timeout(12000) });
      const rawText = await resp.text();
      if (!resp.ok || rawText.trim().startsWith('<')) continue;
      const data = JSON.parse(rawText) as {
        status?: boolean;
        result?: { id?: string; taskId?: string; status?: string; url?: string; videoUrl?: string };
        error?: string;
      };
      if (data?.status === false) continue;

      const upstreamJobId = String(data?.result?.taskId || data?.result?.id || '').trim();
      const readyUrl = extractVideoUrlFromPayload(data);
      const rawStatus = String(data?.result?.status || '').toLowerCase();

      if (readyUrl) {
        const stored: StoredSoraJob = {
          loidTaskId,
          prompt: cleanPrompt,
          provider: route === '/ai/sora' ? 'obitotech-sora' : 'obitotech-video',
          upstreamJobId: upstreamJobId || loidTaskId,
          status: 'completed',
          rawVideoUrl: readyUrl,
          originLabel: route === '/ai/sora' ? 'Sora AI · LOID Neural' : 'AI Video · LOID Neural',
          createdAt: now,
          updatedAt: now,
        };
        await params.store.put(stored);
        return { ok: true, job: toPublicSoraJob(stored) };
      }

      if (upstreamJobId && rawStatus !== 'failed' && rawStatus !== 'error') {
        const stored: StoredSoraJob = {
          loidTaskId,
          prompt: cleanPrompt,
          provider: route === '/ai/sora' ? 'obitotech-sora' : 'obitotech-video',
          upstreamJobId,
          status: 'processing',
          originLabel: route === '/ai/sora' ? 'Sora AI · LOID Neural' : 'AI Video · LOID Neural',
          createdAt: now,
          updatedAt: now,
        };
        await params.store.put(stored);
        return { ok: true, job: toPublicSoraJob(stored) };
      }
    } catch {
      // continue to next route
    }
  }

  // 2. Fallback path: OmegaTech /api/ai/Sora?action=generate (captures token server-side ONLY!)
  try {
    const omegaUrl = new URL(`${OMEGATECH_BASE_URL}/api/ai/Sora`);
    omegaUrl.searchParams.set('action', 'generate');
    omegaUrl.searchParams.set('prompt', cleanPrompt);
    omegaUrl.searchParams.set('wait', 'false');

    const resp = await fetch(omegaUrl.toString(), { signal: AbortSignal.timeout(7000) });
    const rawText = await resp.text();
    if (resp.ok && !rawText.trim().startsWith('<')) {
      const data = JSON.parse(rawText) as {
        success?: boolean;
        status?: boolean;
        jobId?: string;
        token?: string;
        url?: string;
        videoUrl?: string;
        result?: {
          jobId?: string;
          id?: string;
          token?: string;
          status?: string;
          url?: string;
          videoUrl?: string;
        };
      };
      const r = data?.result;
      const upstreamJobId = String(r?.jobId || r?.id || data?.jobId || '').trim();
      const upstreamToken = String(r?.token || data?.token || '').trim() || undefined;
      const readyUrl = extractVideoUrlFromPayload(data);

      if (readyUrl) {
        const stored: StoredSoraJob = {
          loidTaskId,
          prompt: cleanPrompt,
          provider: 'omegatech-sora',
          upstreamJobId: upstreamJobId || loidTaskId,
          upstreamToken,
          status: 'completed',
          rawVideoUrl: readyUrl,
          originLabel: 'Sora AI · LOID Core',
          createdAt: now,
          updatedAt: now,
        };
        await params.store.put(stored);
        return { ok: true, job: toPublicSoraJob(stored) };
      }

      if (upstreamJobId) {
        const stored: StoredSoraJob = {
          loidTaskId,
          prompt: cleanPrompt,
          provider: 'omegatech-sora',
          upstreamJobId,
          upstreamToken,
          status: 'processing',
          originLabel: 'Sora AI · LOID Core',
          createdAt: now,
          updatedAt: now,
        };
        await params.store.put(stored);
        return { ok: true, job: toPublicSoraJob(stored) };
      }
    }
  } catch {
    // OmegaTech Sora unavailable
  }

  return {
    ok: false,
    status: 502,
    error: 'Nenhum motor de geração de vídeo Sora AI respondeu no momento. Tente novamente em instantes.',
  };
}

export async function checkSoraVideoStatus(params: {
  loidTaskId: string;
  store: SoraJobStore;
}): Promise<{ ok: true; job: PublicSoraJob } | { ok: false; status: number; error: string }> {
  const cleanId = String(params.loidTaskId || '').trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Identificador da tarefa ausente.' };
  }

  const job = await params.store.get(cleanId);
  if (!job) {
    return { ok: false, status: 404, error: 'Tarefa de vídeo não encontrada ou expirada.' };
  }

  if (job.status === 'completed' || job.status === 'failed') {
    return { ok: true, job: toPublicSoraJob(job) };
  }

  // Expire very stale tasks cleanly after 12 minutes
  if (Date.now() - job.createdAt > 12 * 60 * 1000) {
    const expired: StoredSoraJob = {
      ...job,
      status: 'failed',
      error: 'Tempo limite excedido na fila de renderização. Gere novamente.',
      updatedAt: Date.now(),
    };
    await params.store.put(expired);
    return { ok: true, job: toPublicSoraJob(expired) };
  }

  try {
    if (job.provider === 'omegatech-sora') {
      const checkUrl = new URL(`${OMEGATECH_BASE_URL}/api/ai/Sora`);
      checkUrl.searchParams.set('action', 'check');
      checkUrl.searchParams.set('jobId', job.upstreamJobId);
      if (job.upstreamToken) {
        checkUrl.searchParams.set('token', job.upstreamToken);
      }

      const resp = await fetch(checkUrl.toString(), { signal: AbortSignal.timeout(9000) });
      const rawText = await resp.text();
      if (!resp.ok || rawText.trim().startsWith('<')) {
        return { ok: true, job: toPublicSoraJob(job) };
      }
      const data = JSON.parse(rawText) as {
        status?: boolean | string;
        error?: string;
        result?: { status?: string; error?: string };
      };
      const videoUrl = extractVideoUrlFromPayload(data);
      const st = String(data?.result?.status || data?.status || '').toLowerCase();

      if (videoUrl) {
        const done: StoredSoraJob = {
          ...job,
          status: 'completed',
          rawVideoUrl: videoUrl,
          updatedAt: Date.now(),
        };
        await params.store.put(done);
        return { ok: true, job: toPublicSoraJob(done) };
      }
      if (st === 'failed' || st === 'error') {
        const failed: StoredSoraJob = {
          ...job,
          status: 'failed',
          error: normalizeUpstreamError(data?.result?.error || data?.error, resp.status),
          updatedAt: Date.now(),
        };
        await params.store.put(failed);
        return { ok: true, job: toPublicSoraJob(failed) };
      }
      return { ok: true, job: toPublicSoraJob(job) };
    }

    // ObitoTech /ai/video/:id polling
    const statusUrl = `${OBITOTECH_BASE_URL}/ai/video/${encodeURIComponent(job.upstreamJobId)}`;
    const resp = await fetch(statusUrl, { signal: AbortSignal.timeout(9000) });
    const rawText = await resp.text();
    if (!resp.ok || rawText.trim().startsWith('<')) {
      return { ok: true, job: toPublicSoraJob(job) };
    }

    const data = JSON.parse(rawText) as {
      status?: boolean;
      error?: string;
      result?: { status?: string; url?: string; videoUrl?: string; error?: string };
    };

    const videoUrl = extractVideoUrlFromPayload(data);
    const st = String(data?.result?.status || '').toLowerCase();

    if (videoUrl) {
      const done: StoredSoraJob = {
        ...job,
        status: 'completed',
        rawVideoUrl: videoUrl,
        updatedAt: Date.now(),
      };
      await params.store.put(done);
      return { ok: true, job: toPublicSoraJob(done) };
    }

    if (data?.status === false || st === 'failed' || st === 'error') {
      const failed: StoredSoraJob = {
        ...job,
        status: 'failed',
        error: normalizeUpstreamError(data?.result?.error || data?.error, resp.status),
        updatedAt: Date.now(),
      };
      await params.store.put(failed);
      return { ok: true, job: toPublicSoraJob(failed) };
    }

    return { ok: true, job: toPublicSoraJob(job) };
  } catch {
    return { ok: true, job: toPublicSoraJob(job) };
  }
}
