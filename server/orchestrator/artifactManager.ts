import type { ExpandedAgentRole } from '../../src/types/chat';
import type { WorkspacePatch } from './types';

export function inferPatchFileType(path: string): WorkspacePatch['type'] {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'js';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'ts';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.txt')) return 'txt';
  return 'other';
}

export function extractPatchesFromModelOutput(
  text: string,
  authorAgent: ExpandedAgentRole
): WorkspacePatch[] {
  const patches: WorkspacePatch[] = [];
  const regex = /```([a-zA-Z0-9_-]+):([^\n`]+)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const path = match[2].trim();
    const content = match[3];
    if (!path || !content.trim()) continue;
    patches.push({
      path,
      type: inferPatchFileType(path),
      content,
      authorAgent,
      summary: `Gerado por ${authorAgent}: ${path}`,
    });
  }
  return patches;
}
