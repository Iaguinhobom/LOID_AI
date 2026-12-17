import type { ExpandedAgentRole } from '../../src/types/chat';
import type { ArtifactVersionRecord, SharedWorkspaceSnapshot, WorkspacePatch } from './types';

export class SharedAgentWorkspace {
  private files = new Map<
    string,
    { path: string; type: string; content: string; lastAuthor: ExpandedAgentRole }
  >();
  private versions: ArtifactVersionRecord[] = [];
  private conflicts: string[] = [];
  private lastUpdatedAt = Date.now();

  constructor(
    initialFiles: Array<{ path: string; type: string; content: string; lastAuthor?: ExpandedAgentRole }> = []
  ) {
    for (const f of initialFiles) {
      this.files.set(f.path, {
        path: f.path,
        type: f.type,
        content: f.content,
        lastAuthor: f.lastAuthor || 'SUPERVISOR',
      });
    }
  }

  applyPatches(patches: WorkspacePatch[], summary?: string): {
    version: number;
    modifiedPaths: string[];
    conflictsDetected: string[];
  } {
    const modifiedPaths: string[] = [];
    const conflictsDetected: string[] = [];
    const author: ExpandedAgentRole = patches[0]?.authorAgent || 'DEVELOPER';

    for (const patch of patches) {
      const normPath = patch.path.replace(/^\/+/, '').trim();
      if (!normPath) continue;
      const prev = this.files.get(normPath);
      if (prev && prev.lastAuthor !== patch.authorAgent && prev.content !== patch.content) {
        const msg = `Arquivo "${normPath}" sobrescrito por ${patch.authorAgent} (anterior: ${prev.lastAuthor}).`;
        conflictsDetected.push(msg);
        this.conflicts.push(msg);
      }
      this.files.set(normPath, {
        path: normPath,
        type: patch.type,
        content: patch.content,
        lastAuthor: patch.authorAgent,
      });
      modifiedPaths.push(normPath);
    }

    const versionNumber = this.versions.length + 1;
    const now = Date.now();
    this.lastUpdatedAt = now;
    this.versions.push({
      version: versionNumber,
      createdAt: now,
      authorAgent: author,
      summary: summary || patches.map((p) => p.summary).filter(Boolean).join('; ') || `Versão v${versionNumber}`,
      modifiedPaths,
      files: Array.from(this.files.values()).map((f) => ({
        path: f.path,
        type: f.type,
        content: f.content,
      })),
    });

    return {
      version: versionNumber,
      modifiedPaths,
      conflictsDetected,
    };
  }

  getFilesList(): Array<{ path: string; type: string; content: string; lastAuthor: ExpandedAgentRole }> {
    return Array.from(this.files.values());
  }

  getSnapshot(): SharedWorkspaceSnapshot {
    const record: SharedWorkspaceSnapshot['files'] = {};
    for (const [k, v] of this.files.entries()) {
      record[k] = { ...v };
    }
    return {
      files: record,
      versions: [...this.versions],
      conflicts: [...this.conflicts],
      lastUpdatedAt: this.lastUpdatedAt,
    };
  }
}
