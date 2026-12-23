import crypto from 'node:crypto';
import type { LoidTaskKind, LoidTaskRecord, LoidTaskStatus } from '../src/types/chat';
import { memorySoraJobStore, type SoraJobStore } from './soraService';

const globalTaskState = globalThis as typeof globalThis & {
  __loidTaskStore?: Map<string, LoidTaskRecord>;
  __loidCancelledTaskIds?: Set<string>;
};

const taskMap = (globalTaskState.__loidTaskStore ??= new Map());
const cancelledIds = (globalTaskState.__loidCancelledTaskIds ??= new Set());

export function createTaskRecord(input: {
  id?: string;
  kind: LoidTaskKind;
  title: string;
  status?: LoidTaskStatus;
  stageLabel: string;
  detail?: string;
  resultTab?: LoidTaskRecord['resultTab'];
  resultRefId?: string;
  cancellable?: boolean;
}): LoidTaskRecord {
  const now = Date.now();
  const id =
    (input.id || '').trim() ||
    `task_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const rec: LoidTaskRecord = {
    id,
    kind: input.kind,
    title: String(input.title || 'Tarefa LOID').slice(0, 120),
    status: input.status || 'processing',
    stageLabel: String(input.stageLabel || 'Processando').slice(0, 90),
    detail: input.detail ? String(input.detail).slice(0, 220) : undefined,
    resultTab: input.resultTab,
    resultRefId: input.resultRefId,
    retries: 0,
    cancellable: input.cancellable !== false,
    createdAt: now,
    updatedAt: now,
  };
  taskMap.set(id, rec);
  if (taskMap.size > 120) {
    const oldest = Array.from(taskMap.values())
      .sort((a, b) => a.updatedAt - b.updatedAt)
      .slice(0, taskMap.size - 100);
    for (const old of oldest) {
      taskMap.delete(old.id);
    }
  }
  return rec;
}

export function updateTaskRecord(
  id: string,
  patch: Partial<
    Pick<
      LoidTaskRecord,
      'status' | 'stageLabel' | 'detail' | 'error' | 'resultTab' | 'resultRefId' | 'retries' | 'cancellable'
    >
  >
): LoidTaskRecord | null {
  const existing = taskMap.get(id);
  if (!existing) return null;
  if (cancelledIds.has(id) && patch.status && patch.status !== 'cancelled') {
    return existing;
  }
  const updated: LoidTaskRecord = {
    ...existing,
    ...patch,
    stageLabel: patch.stageLabel ? patch.stageLabel.slice(0, 90) : existing.stageLabel,
    detail: patch.detail !== undefined ? patch.detail?.slice(0, 220) : existing.detail,
    error: patch.error !== undefined ? patch.error?.slice(0, 220) : existing.error,
    updatedAt: Date.now(),
  };
  taskMap.set(id, updated);
  return updated;
}

export function isTaskCancelled(id: string): boolean {
  return cancelledIds.has(id) || taskMap.get(id)?.status === 'cancelled';
}

export function cancelTaskRecord(id: string): LoidTaskRecord | null {
  cancelledIds.add(id);
  const existing = taskMap.get(id);
  if (!existing) return null;
  if (existing.status === 'completed' || existing.status === 'failed' || existing.status === 'partial') {
    return existing;
  }
  const next: LoidTaskRecord = {
    ...existing,
    status: 'cancelled',
    stageLabel: 'Cancelado pelo usuário',
    cancellable: false,
    updatedAt: Date.now(),
  };
  taskMap.set(id, next);
  return next;
}

export function deleteTaskRecord(id: string): boolean {
  cancelledIds.delete(id);
  return taskMap.delete(id);
}

const taskChangeListeners = new Set<(tasks: LoidTaskRecord[]) => void>();

export function onTaskStoreChange(listener: (tasks: LoidTaskRecord[]) => void): () => void {
  taskChangeListeners.add(listener);
  return () => taskChangeListeners.delete(listener);
}

function notifyTaskStoreChanged() {
  if (taskChangeListeners.size === 0) return;
  const snapshot = Array.from(taskMap.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 60);
  for (const listener of taskChangeListeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

export function hydrateTaskRecords(records: LoidTaskRecord[]): void {
  for (const rec of records) {
    if (rec?.id && !taskMap.has(rec.id)) {
      // Never resume stale in-flight tasks from previous process as active processing
      const safeStatus: LoidTaskStatus =
        rec.status === 'processing' || rec.status === 'queued' || rec.status === 'verifying'
          ? 'failed'
          : rec.status;
      taskMap.set(rec.id, {
        ...rec,
        status: safeStatus,
        cancellable: safeStatus === 'awaiting_approval',
        ...(safeStatus === 'failed' && rec.status !== 'failed'
          ? { error: rec.error || 'Interrompido após reinício do servidor.' }
          : {}),
      });
    }
  }
}

export const createLoidTask = createTaskRecord;
export const updateLoidTask = updateTaskRecord;

export async function listUnifiedTasks(soraStore: SoraJobStore = memorySoraJobStore): Promise<LoidTaskRecord[]> {
  const merged = new Map<string, LoidTaskRecord>();
  for (const t of taskMap.values()) {
    merged.set(t.id, t);
  }

  try {
    const soraJobs = await soraStore.list();
    for (const job of soraJobs.slice(0, 25)) {
      if (merged.has(job.loidTaskId)) continue;
      const isCancelled = cancelledIds.has(job.loidTaskId);
      const status: LoidTaskStatus = isCancelled
        ? 'cancelled'
        : job.status === 'completed'
          ? 'completed'
          : job.status === 'failed'
            ? 'failed'
            : 'processing';
      merged.set(job.loidTaskId, {
        id: job.loidTaskId,
        kind: 'video',
        title: `Vídeo Sora: ${job.prompt.slice(0, 68)}`,
        status,
        stageLabel:
          status === 'completed'
            ? 'Vídeo MP4 pronto'
            : status === 'failed'
              ? 'Falha na geração'
              : status === 'cancelled'
                ? 'Cancelado'
                : 'Renderizando no provedor de vídeo',
        detail: job.originLabel,
        error: job.error,
        retries: 0,
        cancellable: status === 'processing',
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      });
    }
  } catch {
    // ignore store list failure
  }

  notifyTaskStoreChanged();
  return Array.from(merged.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 60);
}
