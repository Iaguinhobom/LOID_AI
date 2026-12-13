import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WorkspaceFile } from '../types/chat';
import { inferLanguageFromFilename, makeId } from '../utils/chatLogic';

interface FileWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: WorkspaceFile[];
  activeFileId: string | null;
  onSelectFile: (id: string | null) => void;
  onSaveFiles: (files: WorkspaceFile[]) => void;
  onAskLoidToEdit: (file: WorkspaceFile, instruction: string) => void;
}

export function FileWorkspaceModal({
  isOpen,
  onClose,
  files,
  activeFileId,
  onSelectFile,
  onSaveFiles,
  onAskLoidToEdit,
}: FileWorkspaceModalProps) {
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aiEditInstruction, setAiEditInstruction] = useState('');

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0] ?? null;

  useEffect(() => {
    if (isOpen && !activeFile && files.length === 0) {
      setCreating(true);
    }
  }, [isOpen, activeFile, files.length]);

  if (!isOpen) return null;

  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim().replace(/[<>:"/\\|?*]+/g, '') || 'novo_arquivo.txt';
    const created: WorkspaceFile = {
      id: makeId('wfile'),
      name: clean,
      language: inferLanguageFromFilename(clean),
      content: '',
      updatedAt: Date.now(),
      source: 'user',
    };
    const next = [created, ...files];
    onSaveFiles(next);
    onSelectFile(created.id);
    setNewName('');
    setCreating(false);
  };

  const handleUpdateContent = (content: string) => {
    if (!activeFile) return;
    onSaveFiles(
      files.map((f) =>
        f.id === activeFile.id ? { ...f, content, updatedAt: Date.now() } : f
      )
    );
  };

  const handleRenameActive = (name: string) => {
    if (!activeFile) return;
    const clean = name.trim() || activeFile.name;
    onSaveFiles(
      files.map((f) =>
        f.id === activeFile.id
          ? {
              ...f,
              name: clean,
              language: inferLanguageFromFilename(clean),
              updatedAt: Date.now(),
            }
          : f
      )
    );
  };

  const handleDeleteFile = (id: string) => {
    const next = files.filter((f) => f.id !== id);
    onSaveFiles(next);
    if (activeFile?.id === id) {
      onSelectFile(next[0]?.id ?? null);
    }
  };

  const handleDownloadActive = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyActive = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const canPreview =
    activeFile &&
    (activeFile.language === 'html' ||
      activeFile.language === 'svg' ||
      activeFile.name.endsWith('.html') ||
      activeFile.name.endsWith('.svg'));

  const lineCount = activeFile ? activeFile.content.split('\n').length : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-workspace-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/78 p-2.5 backdrop-blur-md sm:p-5"
    >
      <div className="loid-glass-elevated loid-animate-in flex h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
              <Code2 className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#9693A0]">
                Workspace de Arquivos
              </p>
              <h2 id="file-workspace-title" className="truncate text-base font-bold text-[#F3F2F4]">
                Criar, editar e visualizar arquivos
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C83249] px-3 text-xs font-semibold text-white hover:bg-[#D84158] whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Novo arquivo</span>
              <span className="sm:hidden">Novo</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Workspace de Arquivos"
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] bg-[#101017] text-[#D8D8E0] hover:bg-[#191923] hover:text-[#F3F2F4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {creating && (
          <form
            onSubmit={handleCreateFile}
            className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] bg-[#101017] px-4 py-2.5 sm:px-5"
          >
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome do arquivo (ex.: index.html, script.py, notas.md)…"
              className="h-10 min-w-[160px] flex-1 rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#C83249] px-3.5 text-xs font-semibold text-white hover:bg-[#D84158]"
            >
              Criar
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-10 rounded-xl border border-white/[0.1] px-3 text-xs text-[#D8D8E0] hover:bg-[#191923]"
            >
              Cancelar
            </button>
          </form>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)]">
          {/* File Sidebar */}
          <div className="max-h-40 overflow-y-auto border-b border-white/[0.08] bg-[#08080C] p-2.5 md:max-h-none md:border-r md:border-b-0">
            <p className="px-2 pb-2 text-[11px] font-medium text-[#9693A0]">
              Arquivos ({files.length})
            </p>
            {files.length === 0 ? (
              <p className="px-2 py-4 text-xs leading-relaxed text-[#9693A0]">
                Crie um arquivo acima ou peça ao LOID no chat (ex.: &quot;crie um arquivo index.html&quot;).
              </p>
            ) : (
              <div className="space-y-1">
                {files.map((f) => {
                  const selected = f.id === activeFile?.id;
                  return (
                    <div
                      key={f.id}
                      className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition-colors ${
                        selected
                          ? 'bg-[#C83249]/20 text-[#F3F2F4]'
                          : 'text-[#D8D8E0] hover:bg-[#191923]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectFile(f.id);
                          setShowPreview(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-mono text-xs font-medium">{f.name}</p>
                        <p className="text-[10px] text-[#9693A0]">
                          {f.source === 'loid' ? 'Criado pelo LOID' : 'Local'} · {f.language}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(f.id)}
                        aria-label={`Remover ${f.name}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded text-[#9693A0] opacity-80 hover:bg-white/[0.08] hover:text-[#E05267] group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Editor & Preview Area */}
          <div className="flex min-h-0 flex-col bg-[#101017]">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="text"
                      aria-label="Nome do arquivo"
                      value={activeFile.name}
                      onChange={(e) => handleRenameActive(e.target.value)}
                      className="h-9 w-36 rounded-lg border border-white/[0.08] bg-[#08080C] px-2.5 font-mono text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none sm:w-60"
                    />
                    <span className="text-[11px] tabular-nums text-[#9693A0]">
                      {lineCount} linhas · {activeFile.content.length} chars
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canPreview && (
                      <button
                        type="button"
                        onClick={() => setShowPreview((v) => !v)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          showPreview
                            ? 'border-[#C83249]/50 bg-[#C83249]/20 text-white'
                            : 'border-white/[0.1] bg-[#08080C] text-[#D8D8E0] hover:bg-[#191923]'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{showPreview ? 'Editar Código' : 'Visualizar'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleCopyActive}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs font-medium text-[#D8D8E0] hover:bg-[#191923]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadActive}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#C83249]/40 bg-[#C83249]/15 px-2.5 text-xs font-medium text-[#F3F2F4] hover:bg-[#C83249]/25"
                    >
                      <Download className="h-3.5 w-3.5 text-[#E05267]" />
                      <span>Baixar</span>
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-hidden">
                  {showPreview && canPreview ? (
                    <iframe
                      title={`Preview de ${activeFile.name}`}
                      sandbox="allow-scripts"
                      srcDoc={activeFile.content}
                      className="h-full w-full bg-white"
                    />
                  ) : (
                    <textarea
                      aria-label="Conteúdo do arquivo"
                      value={activeFile.content}
                      onChange={(e) => handleUpdateContent(e.target.value)}
                      spellCheck={false}
                      placeholder="Escreva ou cole o conteúdo do arquivo aqui…"
                      className="h-full w-full resize-none bg-[#08080C] p-4 font-mono text-[13px] leading-relaxed text-[#F3F2F4] focus:outline-none"
                    />
                  )}
                </div>

                {/* Ask LOID to edit this file */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const instr = aiEditInstruction.trim();
                    if (!instr) return;
                    onAskLoidToEdit(activeFile, instr);
                    setAiEditInstruction('');
                    onClose();
                  }}
                  className="flex items-center gap-2 border-t border-white/[0.08] bg-[#101017] px-4 py-2.5"
                >
                  <input
                    type="text"
                    value={aiEditInstruction}
                    onChange={(e) => setAiEditInstruction(e.target.value)}
                    placeholder={`Pedir ao LOID para editar "${activeFile.name}"…`}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!aiEditInstruction.trim()}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#C83249] px-3.5 text-xs font-semibold text-white hover:bg-[#D84158] disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Editar com LOID</span>
                    <span className="sm:hidden">Editar</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div className="max-w-sm space-y-2">
                  <p className="text-sm font-semibold text-[#F3F2F4]">Nenhum arquivo aberto</p>
                  <p className="text-xs leading-relaxed text-[#9693A0]">
                    Clique em &quot;Novo arquivo&quot; ou peça para o LOID criar qualquer arquivo no chat para editar, visualizar e baixar aqui.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
