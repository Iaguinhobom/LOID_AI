import fs from 'node:fs';
import path from 'node:path';
import type { EvalRunRecord, LoidTaskRecord } from '../src/types/chat';
import { hydrateEvalHistory, listEvalHistory, onEvalHistoryChange } from './evalLabService';
import { hydrateTaskRecords, onTaskStoreChange } from './taskCenterService';

/**
 * Node-only local JSON persistence for Task Center and Eval Lab history.
 * NEVER imported by server/worker.ts so Cloudflare Worker builds remain bundle-clean.
 */

const TASKS_STATE_FILE = path.resolve(process.cwd(), '.loid-tasks.json');
const EVAL_STATE_FILE = path.resolve(process.cwd(), '.loid-eval.json');

function safeReadJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJsonAtomic(filePath: string, data: unknown): void {
  try {
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    // Non-fatal in read-only or ephemeral directories
  }
}

export function initLocalRuntimePersistence(): void {
  const savedTasks = safeReadJson<LoidTaskRecord[]>(TASKS_STATE_FILE);
  if (Array.isArray(savedTasks) && savedTasks.length > 0) {
    hydrateTaskRecords(savedTasks);
  }

  const savedEval = safeReadJson<EvalRunRecord[]>(EVAL_STATE_FILE);
  if (Array.isArray(savedEval) && savedEval.length > 0) {
    hydrateEvalHistory(savedEval);
  }

  onTaskStoreChange((tasks) => {
    safeWriteJsonAtomic(TASKS_STATE_FILE, tasks.slice(0, 60));
  });

  onEvalHistoryChange((history) => {
    safeWriteJsonAtomic(EVAL_STATE_FILE, history.slice(0, 35));
  });
}

export function getEvalStateSnapshotForDisk(): EvalRunRecord[] {
  return listEvalHistory();
}
