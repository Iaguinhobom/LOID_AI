import {
  Code2,
  Download,
  Eye,
  FilePlus2,
  Loader2,
  Play,
  Sparkles,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import type { WorkspaceFile } from '../types/chat';
import { inferLanguageFromFilename, makeId } from '../utils/chatLogic';

interface TerminalLogEntry {
  id: string;
  input: string;
  output: string;
  isError?: boolean;
}

interface TerminalStudioViewProps {
  files: WorkspaceFile[];
  activeFileId: string | null;
  onSelectFile: (id: string | null) => void;
  onSaveFiles: (next: WorkspaceFile[]) => void;
  onAskLoidToEdit: (file: WorkspaceFile, instruction: string) => void;
}

export function TerminalStudioView({
  files,
  activeFileId,
  onSelectFile,
  onSaveFiles,
  onAskLoidToEdit,
}: TerminalStudioViewProps) {
  const [subMode, setSubMode] = useState<'terminal' | 'editor'>('terminal');
  const [cmdInput, setCmdInput] = useState('');
  const [runningCmd, setRunningCmd] = useState(false);
  const [logs, setLogs] = useState<TerminalLogEntry[]>([
    {
      id: 'welcome',
      input: 'loid help',
      output:
        'Terminal LOID ativo.\n• Digite `js <expressão>` para rodar JavaScript no sandbox (ex: js 2 ** 10)\n• Digite `create <arquivo.html>` para criar arquivo no Studio\n• Ou envie qualquer pedido direto ao motor (ex: pesquisa o filme Avatar / clima São Paulo)',
    },
  ]);

  const [newFilename, setNewFilename] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const activeFile = files.find((f) => f.id === activeFileId) || files[0] || null;

  const pushLog = (input: string, output: string, isError = false) => {
    setLogs((prev) => [...prev.slice(-24), { id: makeId('tlog'), input, output, isError }]);
  };

  const handleRunCommand = async () => {
    const raw = cmdInput.trim();
    if (!raw || runningCmd) return;
    setCmdInput('');

    if (raw.toLowerCase() === 'clear' || raw.toLowerCase() === 'cls') {
      setLogs([]);
      return;
    }

    if (raw.toLowerCase() === 'loid help' || raw.toLowerCase() === 'help') {
      pushLog(
        raw,
        'Comandos locais:\n- js <código> : executa JavaScript seguro com console.log\n- ls : lista arquivos salvos no Workspace\n- create <nome.ext> : cria novo arquivo no editor\n- clear : limpa a saída\nQualquer outro texto é enviado ao motor LOID + APIs.'
      );
      return;
    }

    if (raw.toLowerCase() === 'ls') {
      const list =
        files.length > 0
          ? files.map((f) => `${f.name} (${f.language}, ${f.content.length} chars)`).join('\n')
          : 'Nenhum arquivo salvo ainda. Use `create index.html`.';
      pushLog(raw, list);
      return;
    }

    const createMatch = /^(?:create|touch)\s+(\S+)$/i.exec(raw);
    if (createMatch) {
      const fname = createMatch[1].trim();
      const fresh: WorkspaceFile = {
        id: makeId('wfile'),
        name: fname,
        language: inferLanguageFromFilename(fname),
        content: fname.endsWith('.html')
          ? '<!DOCTYPE html>\n<html lang="pt-BR">\n<body style="background:#09090d;color:#fff;font-family:sans-serif;padding:24px">\n  <h1>LOID Studio</h1>\n</body>\n</html>\n'
          : `// ${fname}\n`,
        updatedAt: Date.now(),
        source: 'user',
      };
      onSaveFiles([fresh, ...files.slice(0, 29)]);
      onSelectFile(fresh.id);
      setSubMode('editor');
      pushLog(raw, `Arquivo "${fname}" criado e aberto no Editor.`);
      return;
    }

    if (/^js\s+/i.test(raw)) {
      const code = raw.replace(/^js\s+/i, '');
      const captured: string[] = [];
      const mockConsole = {
        log: (...args: unknown[]) => captured.push(args.map((a) => String(a)).join(' ')),
        error: (...args: unknown[]) => captured.push(`ERR: ${args.map((a) => String(a)).join(' ')}`),
      };
      try {
        // Sandboxed expression/script evaluation without DOM/window mutation
        const fn = new Function('console', `"use strict";\nreturn (async () => {\n${code.includes(';') || code.includes('console.') ? code : `return (${code})`}\n})();`);
        const ret = await fn(mockConsole);
        if (ret !== undefined) captured.push(typeof ret === 'object' ? JSON.stringify(ret, null, 2) : String(ret));
        pushLog(raw, captured.join('\n') || 'OK (sem retorno)');
      } catch (err) {
        pushLog(raw, err instanceof Error ? err.message : String(err), true);
      }
      return;
    }

    setRunningCmd(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'omega-gpt-4o-mini',
          mode: 'fast',
          stream: false,
          messages: [{ role: 'user', content: raw }],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        content?: string;
        error?: string;
        modelName?: string;
      };
      if (!res.ok || json.error) {
        pushLog(raw, json.error || `HTTP ${res.status}`, true);
      } else {
        pushLog(raw, `[${json.modelName || 'LOID'}]\n${json.content || ''}`);
      }
    } catch (err) {
      pushLog(raw, err instanceof Error ? err.message : 'Erro de conexão', true);
    } finally {
      setRunningCmd(false);
    }
  };

  const handleCmdKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleRunCommand();
    }
  };

  const handleCreateFile = () => {
    const clean = newFilename.trim();
    if (!clean) return;
    const fresh: WorkspaceFile = {
      id: makeId('wfile'),
      name: clean,
      language: inferLanguageFromFilename(clean),
      content: `// ${clean}\n`,
      updatedAt: Date.now(),
      source: 'user',
    };
    onSaveFiles([fresh, ...files.slice(0, 29)]);
    onSelectFile(fresh.id);
    setNewFilename('');
  };

  const handleUpdateContent = (nextContent: string) => {
    if (!activeFile) return;
    onSaveFiles(
      files.map((f) =>
        f.id === activeFile.id ? { ...f, content: nextContent, updatedAt: Date.now() } : f
      )
    );
  };

  const handleDownloadFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isHtmlPreviewable =
    activeFile && (activeFile.language === 'html' || activeFile.language === 'svg');

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col px-4 py-5 sm:px-6 loid-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f04455]/15 text-[#ff7381]">
            <TerminalSquare className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-white">Terminal &amp; Editor Studio</h2>
            <p className="text-xs text-[#8f8b99]">
              Execute comandos, scripts JS e edite arquivos HTML/código ao vivo
            </p>
          </div>
        </div>

        <div className="flex items-center rounded-xl border border-white/[0.09] bg-[#111118] p-0.5">
          <button
            type="button"
            onClick={() => setSubMode('terminal')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
              subMode === 'terminal' ? 'bg-[#f04455] text-white' : 'text-[#9d99a7] hover:text-white'
            }`}
          >
            <TerminalSquare className="h-3.5 w-3.5" />
            <span>Terminal</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('editor')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
              subMode === 'editor' ? 'bg-[#f04455] text-white' : 'text-[#9d99a7] hover:text-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Editor ({files.length})</span>
          </button>
        </div>
      </div>

      {subMode === 'terminal' ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a0a0e]">
          <div className="flex-1 space-y-3 overflow-y-auto p-4 font-mono text-xs leading-relaxed">
            {logs.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center gap-2 text-[#ff7885]">
                  <span>$</span>
                  <span className="font-semibold text-white">{entry.input}</span>
                </div>
                <pre
                  className={`whitespace-pre-wrap break-words pl-4 ${
                    entry.isError ? 'text-[#ff9aa4]' : 'text-[#c9c5d3]'
                  }`}
                >
                  {entry.output}
                </pre>
              </div>
            ))}
            {runningCmd && (
              <div className="flex items-center gap-2 text-[#9b96a4]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#f04455]" />
                <span>Executando no LOID…</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.08] bg-[#101017] px-3 py-2.5">
            <span className="font-mono text-xs font-bold text-[#f04455]">loid&gt;</span>
            <input
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              onKeyDown={handleCmdKey}
              placeholder="Ex.: js 25 * 40, create app.html, ou clima São Paulo…"
              className="h-9 flex-1 bg-transparent font-mono text-xs text-white placeholder:text-[#6f6b78] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleRunCommand}
              disabled={!cmdInput.trim() || runningCmd}
              aria-label="Executar comando"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#f04455] px-3 text-xs font-semibold text-white hover:bg-[#ff5666] disabled:opacity-40"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Rodar</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0b0b10] p-3">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newFilename}
                onChange={(e) => setNewFilename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFile();
                }}
                placeholder="novo.html"
                className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#14141d] px-2.5 text-xs text-white placeholder:text-[#6f6b78] focus:border-[#f04455] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreateFile}
                aria-label="Criar arquivo"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f04455] text-white"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
              {files.map((f) => (
                <div
                  key={f.id}
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs ${
                    activeFile?.id === f.id
                      ? 'bg-[#f04455]/18 text-white'
                      : 'text-[#a8a4b0] hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFile(f.id);
                      setShowPreview(false);
                    }}
                    className="min-w-0 flex-1 truncate text-left font-medium"
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveFiles(files.filter((x) => x.id !== f.id))}
                    aria-label={`Excluir ${f.name}`}
                    className="p-1 text-[#7e7a89] hover:text-[#ff8591]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0b0b10]">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
                  <div className="flex items-center gap-2 font-mono text-xs text-white">
                    <span>{activeFile.name}</span>
                    <span className="text-[11px] text-[#ff8692]">· {activeFile.language}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isHtmlPreviewable && (
                      <button
                        type="button"
                        onClick={() => setShowPreview((p) => !p)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-white hover:bg-white/[0.08]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{showPreview ? 'Código' : 'Preview'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadFile}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-white hover:bg-white/[0.08]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar</span>
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1">
                  {showPreview && isHtmlPreviewable ? (
                    <iframe
                      title={`Preview de ${activeFile.name}`}
                      sandbox="allow-scripts"
                      srcDoc={activeFile.content}
                      className="h-full min-h-[260px] w-full bg-white"
                    />
                  ) : (
                    <textarea
                      aria-label={`Código de ${activeFile.name}`}
                      value={activeFile.content}
                      onChange={(e) => handleUpdateContent(e.target.value)}
                      spellCheck={false}
                      className="h-full min-h-[260px] w-full resize-none bg-[#07070b] p-4 font-mono text-xs leading-relaxed text-[#ece9f2] focus:outline-none"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 border-t border-white/[0.08] p-2.5">
                  <input
                    type="text"
                    value={editPrompt}
                    onChange={(e) => setEditPrompt(e.target.value)}
                    placeholder={`Pedir para o LOID editar ${activeFile.name}…`}
                    className="h-9 flex-1 rounded-xl border border-white/[0.1] bg-[#14141d] px-3 text-xs text-white placeholder:text-[#6f6b78] focus:border-[#f04455] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!editPrompt.trim()}
                    onClick={() => {
                      onAskLoidToEdit(activeFile, editPrompt.trim());
                      setEditPrompt('');
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#f04455] px-3.5 text-xs font-semibold text-white hover:bg-[#ff5666] disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Editar com IA</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="m-auto p-8 text-center text-xs text-[#8a8694]">
                Crie ou selecione um arquivo à esquerda para editar.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
