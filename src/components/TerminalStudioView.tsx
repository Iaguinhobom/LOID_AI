import {
  Code2,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  Gamepad2,
  Globe,
  ImagePlus,
  Loader2,
  Play,
  Rocket,
  Search,
  Sparkles,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import type { WorkspaceFile } from '../types/chat';
import { inferLanguageFromFilename, makeId } from '../utils/chatLogic';
import { isPlayableGameArtifact } from '../utils/gameArcade';
import { GameArcadePlayer } from './GameArcadePlayer';
import { WebsitePreviewCard } from './WebsitePreviewCard';

interface TerminalLogEntry {
  id: string;
  input: string;
  output: string;
  isError?: boolean;
}

interface StudioApiImage {
  url: string;
  title: string;
  source: string;
}

interface HostedSiteItem {
  slug: string;
  title: string;
  url: string;
  updatedAt: number;
}

interface TerminalStudioViewProps {
  files: WorkspaceFile[];
  activeFileId: string | null;
  onSelectFile: (id: string | null) => void;
  onSaveFiles: (next: WorkspaceFile[]) => void;
  onAskLoidToEdit: (file: WorkspaceFile, instruction: string) => void;
}

type StudioTab = 'sites' | 'games' | 'terminal' | 'editor';
type GameStyleMode = '2D Arcade' | '3D Three.js' | 'Pixel Art';

export function TerminalStudioView({
  files,
  activeFileId,
  onSelectFile,
  onSaveFiles,
  onAskLoidToEdit,
}: TerminalStudioViewProps) {
  const [subMode, setSubMode] = useState<StudioTab>('sites');

  // Website Builder state
  const [sitePrompt, setSitePrompt] = useState('');
  const [siteGenerating, setSiteGenerating] = useState(false);
  const [siteStatus, setSiteStatus] = useState('');
  const [siteImages, setSiteImages] = useState<StudioApiImage[]>([]);
  const [searchingImages, setSearchingImages] = useState(false);

  // Game Forge state
  const [gamePrompt, setGamePrompt] = useState('');
  const [gameStyle, setGameStyle] = useState<GameStyleMode>('2D Arcade');
  const [gameGenerating, setGameGenerating] = useState(false);
  const [gameStatus, setGameStatus] = useState('');
  const [gameTextures, setGameTextures] = useState<StudioApiImage[]>([]);
  const [mobileSiteFormOpen, setMobileSiteFormOpen] = useState(true);
  const [mobileGameFormOpen, setMobileGameFormOpen] = useState(true);

  // Terminal state
  const [cmdInput, setCmdInput] = useState('');
  const [runningCmd, setRunningCmd] = useState(false);
  const [logs, setLogs] = useState<TerminalLogEntry[]>([
    {
      id: 'welcome',
      input: 'loid help',
      output:
        'LOID Terminal Studio ativo.\n• `js <expressão>` para executar JavaScript no sandbox (ex: js 2 ** 10)\n• `create <arquivo.html>` para criar arquivo no Editor\n• Ou envie qualquer pedido direto ao motor LOID',
    },
  ]);

  // Editor & Published sites state
  const [newFilename, setNewFilename] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [publishedSites, setPublishedSites] = useState<HostedSiteItem[]>([]);

  const activeFile = files.find((f) => f.id === activeFileId) || files[0] || null;
  const activeSiteFile =
    files.find((f) => f.id === activeFileId && !isPlayableGameArtifact(f.name, f.language, f.content) && f.language === 'html') ||
    files.find((f) => !isPlayableGameArtifact(f.name, f.language, f.content) && f.language === 'html') ||
    null;
  const activeGameFile =
    files.find((f) => f.id === activeFileId && isPlayableGameArtifact(f.name, f.language, f.content)) ||
    files.find((f) => isPlayableGameArtifact(f.name, f.language, f.content)) ||
    null;

  const refreshPublishedSites = async () => {
    try {
      const r = await fetch('/api/sites', { cache: 'no-store' });
      if (!r.ok) return;
      const j = (await r.json().catch(() => null)) as { sites?: HostedSiteItem[] } | null;
      if (Array.isArray(j?.sites)) {
        setPublishedSites(j.sites);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshPublishedSites();
  }, [subMode]);

  const pushLog = (input: string, output: string, isError = false) => {
    setLogs((prev) => [...prev.slice(-24), { id: makeId('tlog'), input, output, isError }]);
  };

  const handleFetchStudioAssets = async (query: string, kind: 'site' | 'game') => {
    const clean = query.trim();
    if (!clean) return;
    setSearchingImages(true);
    try {
      const r = await fetch(
        `/api/studio/images?q=${encodeURIComponent(clean)}&kind=${kind}`,
        { cache: 'no-store' }
      );
      const j = (await r.json().catch(() => null)) as { images?: StudioApiImage[] } | null;
      if (Array.isArray(j?.images)) {
        if (kind === 'site') setSiteImages(j.images);
        else setGameTextures(j.images);
      }
    } catch {
      // ignore
    } finally {
      setSearchingImages(false);
    }
  };

  const extractHtmlArtifact = (reply: string, defaultName: string): { fname: string; code: string } | null => {
    const normalizeUnclosedHtml = (raw: string): string => {
      let cleaned = raw.trim().replace(/```+$/g, '').trim();
      if (!cleaned) return '';
      if (!/<\/body>/i.test(cleaned)) cleaned += '\n</body>';
      if (!/<\/html>/i.test(cleaned)) cleaned += '\n</html>';
      return cleaned;
    };

    const fenced = /```(?:html|htm)?:?([^\s`]+)?\n([\s\S]*?)```/i.exec(reply);
    if (fenced?.[2]?.trim()) {
      const rawName = fenced[1]?.trim();
      return {
        fname: rawName && rawName.includes('.') ? rawName : defaultName,
        code: normalizeUnclosedHtml(fenced[2]),
      };
    }

    const openFence = /```(?:html|htm)?:?([^\s`]+)?\n([\s\S]+)$/i.exec(reply);
    if (openFence?.[2]?.trim() && /<(?:!doctype\s+html|html|body|main|section|canvas)/i.test(openFence[2])) {
      const rawName = openFence[1]?.trim();
      return {
        fname: rawName && rawName.includes('.') ? rawName : defaultName,
        code: normalizeUnclosedHtml(openFence[2]),
      };
    }

    const rawHtmlIdx = reply.search(/<!doctype\s+html|<html[\s>]|<body[\s>]/i);
    if (rawHtmlIdx !== -1) {
      const endMatch = /<\/html>/i.exec(reply.slice(rawHtmlIdx));
      if (endMatch) {
        return {
          fname: defaultName,
          code: reply.slice(rawHtmlIdx, rawHtmlIdx + endMatch.index + endMatch[0].length),
        };
      }
      return {
        fname: defaultName,
        code: normalizeUnclosedHtml(reply.slice(rawHtmlIdx)),
      };
    }
    return null;
  };

  const handleBuildSite = async (customPrompt?: string) => {
    const promptText = (customPrompt ?? sitePrompt).trim();
    if (!promptText || siteGenerating) return;
    setSiteGenerating(true);
    setSiteStatus('Buscando fotos reais nas APIs Pinterest, Google e Bing e construindo seu site…');

    handleFetchStudioAssets(promptText, 'site');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-5.4-mini',
          mode: 'deep',
          stream: false,
          messages: [{ role: 'user', content: `/site ${promptText}` }],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { content?: string; error?: string };
      if (!res.ok || json.error || !json.content) {
        setSiteStatus(json.error || 'Erro ao gerar site. Tente descrever novamente.');
      } else {
        const extracted = extractHtmlArtifact(json.content, 'index.html');
        if (extracted) {
          const fresh: WorkspaceFile = {
            id: makeId('wfile'),
            name: extracted.fname,
            language: 'html',
            content: extracted.code,
            updatedAt: Date.now(),
            source: 'loid',
          };
          onSaveFiles([fresh, ...files.slice(0, 29)]);
          onSelectFile(fresh.id);
          setSiteStatus('Site pronto! Visualize em Celular/PC abaixo ou clique em Publicar no domínio do LOID.');
        } else {
          setSiteStatus('Não foi possível montar o HTML agora. Tente novamente.');
        }
      }
    } catch (err) {
      setSiteStatus(err instanceof Error ? err.message : 'Erro de conexão');
    } finally {
      setSiteGenerating(false);
    }
  };

  const handleForgeGame = async (customPrompt?: string) => {
    const base = (customPrompt ?? gamePrompt).trim();
    if (!base || gameGenerating) return;
    setGameGenerating(true);
    setGameStatus(`Forjando jogo ${gameStyle} e buscando referências visuais…`);

    const fullPrompt = `/jogo [${gameStyle}] ${base}`;
    handleFetchStudioAssets(base, 'game');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-5.4-mini',
          mode: 'deep',
          stream: false,
          messages: [{ role: 'user', content: fullPrompt }],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { content?: string; error?: string };
      if (!res.ok || json.error || !json.content) {
        setGameStatus(json.error || 'Erro ao gerar jogo. Tente novamente.');
      } else {
        const extracted = extractHtmlArtifact(json.content, 'loid_game.html');
        if (extracted) {
          const fresh: WorkspaceFile = {
            id: makeId('wfile'),
            name: extracted.fname,
            language: 'html',
            content: extracted.code,
            updatedAt: Date.now(),
            source: 'loid',
          };
          onSaveFiles([fresh, ...files.slice(0, 29)]);
          onSelectFile(fresh.id);
          setGameStatus('Jogo pronto! Toque em INICIAR ou abra em Tela Cheia.');
        } else {
          setGameStatus('Resposta incompleta ao gerar jogo. Tente novamente.');
        }
      }
    } catch (err) {
      setGameStatus(err instanceof Error ? err.message : 'Erro de conexão');
    } finally {
      setGameGenerating(false);
    }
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
          ? '<!DOCTYPE html>\n<html lang="pt-BR">\n<body style="background:#08080c;color:#fff;font-family:sans-serif;padding:24px">\n  <h1>LOID Studio</h1>\n</body>\n</html>\n'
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
        const fn = new Function(
          'console',
          `"use strict";\nreturn (async () => {\n${code.includes(';') || code.includes('console.') ? code : `return (${code})`}\n})();`
        );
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

  const handleDeletePublishedSite = async (slug: string) => {
    await fetch(`/api/sites/${encodeURIComponent(slug)}`, { method: 'DELETE' }).catch(() => null);
    refreshPublishedSites();
  };

  const isHtmlPreviewable =
    activeFile && (activeFile.language === 'html' || activeFile.language === 'svg');

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col px-3 py-3 sm:px-6 sm:py-5 loid-animate-in">
      {/* Studio Fluid Glass Header */}
      <div className="loid-glass flex flex-col justify-between gap-3 rounded-2xl p-3 sm:flex-row sm:items-center sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/40 bg-[#C83249]/18 text-[#E05267]">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-[#F3F2F4] sm:text-lg">LOID Studios</h2>
            <p className="truncate text-xs text-[#9693A0]">
              Sites no domínio LOID, Jogos 2D/3D/Pixel Art com APIs e Editor ao vivo
            </p>
          </div>
        </div>

        {/* Responsive 4-col grid on mobile so all tabs fit without right-edge clipping */}
        <div
          role="tablist"
          aria-label="Seções do LOID Studios"
          className="grid w-full grid-cols-4 gap-1 rounded-xl border border-white/[0.08] bg-[#08080C]/80 p-1 sm:inline-flex sm:w-auto"
        >
          {(
            [
              { id: 'sites', label: 'Sites', icon: Globe },
              { id: 'games', label: 'Jogos', icon: Gamepad2 },
              { id: 'terminal', label: 'Terminal', icon: TerminalSquare },
              { id: 'editor', label: 'Editor', badge: files.length, icon: Code2 },
            ] as ReadonlyArray<{ id: StudioTab; label: string; badge?: number; icon: typeof Globe }>
          ).map((t) => {
            const Icon = t.icon;
            const active = subMode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubMode(t.id)}
                className={`inline-flex h-8 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium transition-colors sm:px-3 sm:text-xs ${
                  active ? 'bg-[#C83249] text-white shadow-sm' : 'text-[#9693A0] hover:text-[#F3F2F4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
                {typeof t.badge === 'number' && t.badge > 0 && (
                  <span className={`hidden sm:inline text-[10px] opacity-85`}>({t.badge})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SITES & DOMÍNIO */}
      {subMode === 'sites' && (
        <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {activeSiteFile && (
              <button
                type="button"
                onClick={() => setMobileSiteFormOpen((v) => !v)}
                className="loid-glass flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold text-[#F3F2F4] lg:hidden"
              >
                <span>{mobileSiteFormOpen ? 'Ocultar gerador e ver site' : 'Editar ideia ou criar outro site'}</span>
                <span className="text-[11px] text-[#E05267]">{mobileSiteFormOpen ? 'Recolher' : 'Abrir'}</span>
              </button>
            )}
            <div className={`loid-glass rounded-2xl p-3.5 ${!mobileSiteFormOpen && activeSiteFile ? 'hidden lg:block' : ''}`}>
              <label htmlFor="studio-site-prompt" className="block text-xs font-semibold text-[#F3F2F4]">
                Descreva o site para o LOID construir
              </label>
              <textarea
                id="studio-site-prompt"
                rows={3}
                value={sitePrompt}
                onChange={(e) => setSitePrompt(e.target.value)}
                placeholder="Ex.: Landing page de barbearia moderna em preto e dourado com agendamento e galeria de fotos..."
                className="mt-2 w-full resize-none rounded-xl border border-white/[0.1] bg-[#08080C]/90 p-2.5 text-xs leading-relaxed text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  { label: 'Cafeteria Artesanal', q: 'site moderno de cafeteria artesanal com galeria de cafés e menu interativo' },
                  { label: 'Loja Streetwear', q: 'e-commerce de loja streetwear moderna com catálogo de produtos e carrinho' },
                  { label: 'Portfólio Dev', q: 'portfólio profissional escuro de desenvolvedor com projetos e contato' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSitePrompt(preset.q)}
                    className="rounded-lg border border-white/[0.1] bg-[#191923] px-2.5 py-1 text-[11px] text-[#D8D8E0] hover:border-[#C83249]/50 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!sitePrompt.trim() || siteGenerating}
                  onClick={() => handleBuildSite()}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C83249] px-3 text-xs font-semibold text-white hover:bg-[#D84158] disabled:opacity-45"
                >
                  {siteGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
                  <span>{siteGenerating ? 'Forjando site…' : 'Gerar Site com APIs'}</span>
                </button>
                <button
                  type="button"
                  disabled={!sitePrompt.trim() || searchingImages}
                  onClick={() => handleFetchStudioAssets(sitePrompt, 'site')}
                  title="Pré-buscar imagens Google/Bing"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#191923] px-3 text-xs font-medium text-[#D8D8E0] hover:border-[#C83249]/50"
                >
                  {searchingImages ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" /> : <Search className="h-3.5 w-3.5 text-[#E05267]" />}
                  <span>Imagens</span>
                </button>
              </div>

              {siteStatus && (
                <p className="mt-2.5 text-[11px] leading-relaxed text-[#E05267]">{siteStatus}</p>
              )}
            </div>

            {/* Live Image API Strip */}
            {siteImages.length > 0 && (
              <div className="loid-glass rounded-2xl p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#D8D8E0]">
                  <ImagePlus className="h-3.5 w-3.5 text-[#E05267]" />
                  <span>Imagens reais das APIs Pinterest/Google/Bing ({siteImages.length})</span>
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {siteImages.slice(0, 8).map((img) => (
                    <a
                      key={img.url}
                      href={img.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`${img.source}: ${img.title}`}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-white/[0.08] bg-[#08080C]"
                    >
                      <img
                        src={img.url}
                        alt={img.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                        }}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Published Domains Quick List */}
            {publishedSites.length > 0 && (
              <div className="loid-glass rounded-2xl p-3">
                <p className="mb-2 text-[11px] font-semibold text-[#D8D8E0]">
                  Sites publicados no domínio do LOID ({publishedSites.length})
                </p>
                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {publishedSites.map((s) => (
                    <div
                      key={s.slug}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#08080C]/80 px-2.5 py-1.5 text-xs"
                    >
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate font-mono text-[#E05267] hover:underline"
                      >
                        {s.url}
                      </a>
                      <div className="flex items-center gap-1">
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Abrir ${s.url}`}
                          className="grid h-7 w-7 place-items-center rounded-md text-[#D8D8E0] hover:bg-white/[0.08]"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeletePublishedSite(s.slug)}
                          aria-label={`Remover ${s.slug}`}
                          className="grid h-7 w-7 place-items-center rounded-md text-[#9693A0] hover:text-[#E05267]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Website Preview Pane */}
          <div className="loid-glass-elevated flex min-h-[380px] flex-col overflow-hidden rounded-2xl">
            {activeSiteFile ? (
              <WebsitePreviewCard
                filename={activeSiteFile.name}
                code={activeSiteFile.content}
                onShowCode={() => {
                  onSelectFile(activeSiteFile.id);
                  setShowPreview(false);
                  setSubMode('editor');
                }}
              />
            ) : (
              <div className="m-auto flex max-w-sm flex-col items-center p-6 text-center">
                <Globe className="mb-3 h-10 w-10 text-[#E05267]/80" />
                <h3 className="text-sm font-semibold text-[#F3F2F4]">
                  Seu site roda ao vivo aqui e no domínio /s/
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9693A0]">
                  Escolha um modelo ou descreva seu site à esquerda. O LOID busca imagens reais nas APIs Google/Bing e publica com um clique.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GAME FORGE */}
      {subMode === 'games' && (
        <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {activeGameFile && (
              <button
                type="button"
                onClick={() => setMobileGameFormOpen((v) => !v)}
                className="loid-glass flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold text-[#F3F2F4] lg:hidden"
              >
                <span>{mobileGameFormOpen ? 'Ocultar painel e jogar' : 'Criar novo jogo'}</span>
                <span className="text-[11px] text-[#E05267]">{mobileGameFormOpen ? 'Recolher' : 'Abrir'}</span>
              </button>
            )}
            <div className={`loid-glass rounded-2xl p-3.5 ${!mobileGameFormOpen && activeGameFile ? 'hidden lg:block' : ''}`}>
              <span className="block text-xs font-semibold text-[#F3F2F4]">Motor do Jogo</span>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#08080C] p-1">
                {(['2D Arcade', '3D Three.js', 'Pixel Art'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setGameStyle(style)}
                    className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                      gameStyle === style
                        ? 'bg-[#C83249] text-white'
                        : 'text-[#9693A0] hover:text-[#F3F2F4]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>

              <label htmlFor="studio-game-prompt" className="mt-3 block text-xs font-semibold text-[#F3F2F4]">
                Ideia do jogo
              </label>
              <textarea
                id="studio-game-prompt"
                rows={3}
                value={gamePrompt}
                onChange={(e) => setGamePrompt(e.target.value)}
                placeholder="Ex.: Jogo de corrida cyberpunk desviando de obstáculos com turbo, placar e som..."
                className="mt-1.5 w-full resize-none rounded-xl border border-white/[0.1] bg-[#08080C]/90 p-2.5 text-xs leading-relaxed text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  { label: 'Nave Espacial', q: 'nave espacial com chefes e tiros de plasma' },
                  { label: 'Corrida 3D', q: 'corrida futurista em pista neon 3D com velocidade progressiva' },
                  { label: 'Plataforma Retrô', q: 'aventura pixel art pulando plataformas e coletando cristais' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setGamePrompt(preset.q)}
                    className="rounded-lg border border-white/[0.1] bg-[#191923] px-2.5 py-1 text-[11px] text-[#D8D8E0] hover:border-[#C83249]/50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!gamePrompt.trim() || gameGenerating}
                onClick={() => handleForgeGame()}
                className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#C83249] px-3 text-xs font-semibold text-white hover:bg-[#D84158] disabled:opacity-45"
              >
                {gameGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gamepad2 className="h-3.5 w-3.5" />}
                <span>{gameGenerating ? 'Forjando jogo + texturas…' : 'Criar Jogo Jogável'}</span>
              </button>

              {gameStatus && (
                <p className="mt-2.5 text-[11px] leading-relaxed text-[#E05267]">{gameStatus}</p>
              )}
            </div>

            {gameTextures.length > 0 && (
              <div className="loid-glass rounded-2xl p-3">
                <p className="mb-2 text-[11px] font-semibold text-[#D8D8E0]">
                  Referências &amp; Texturas das APIs ({gameTextures.length})
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {gameTextures.slice(0, 8).map((img) => (
                    <a
                      key={img.url}
                      href={img.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="aspect-square overflow-hidden rounded-lg border border-white/[0.08] bg-[#08080C]"
                    >
                      <img
                        src={img.url}
                        alt={img.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                        }}
                        className="h-full w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="loid-glass-elevated flex min-h-[380px] flex-col overflow-hidden rounded-2xl">
            {activeGameFile ? (
              <GameArcadePlayer
                filename={activeGameFile.name}
                code={activeGameFile.content}
                onShowCode={() => {
                  onSelectFile(activeGameFile.id);
                  setShowPreview(false);
                  setSubMode('editor');
                }}
              />
            ) : (
              <div className="m-auto flex max-w-sm flex-col items-center p-6 text-center">
                <Gamepad2 className="mb-3 h-10 w-10 text-[#E05267]/80" />
                <h3 className="text-sm font-semibold text-[#F3F2F4]">LOID Game Forge 2.0</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9693A0]">
                  Escolha 2D Arcade, 3D Three.js ou Pixel Art. Os jogos se ajustam à tela do celular e PC com som, invulnerabilidade inicial e controles táteis.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TERMINAL */}
      {subMode === 'terminal' && (
        <div className="loid-glass-elevated mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#06060A]/80 p-4 font-mono text-xs leading-relaxed">
            {logs.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center gap-2 text-[#E05267]">
                  <span>$</span>
                  <span className="font-semibold text-[#F3F2F4]">{entry.input}</span>
                </div>
                <pre
                  className={`whitespace-pre-wrap break-words pl-4 ${
                    entry.isError ? 'text-[#E05267]' : 'text-[#D8D8E0]'
                  }`}
                >
                  {entry.output}
                </pre>
              </div>
            ))}
            {runningCmd && (
              <div className="flex items-center gap-2 text-[#9693A0]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" />
                <span>Executando no LOID…</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.08] bg-[#101018] px-3 py-2.5">
            <span className="font-mono text-xs font-bold text-[#E05267]">loid&gt;</span>
            <input
              type="text"
              aria-label="Comando do terminal"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              onKeyDown={handleCmdKey}
              placeholder="Ex.: js 25 * 40, create app.html, ou clima São Paulo…"
              className="h-10 min-w-0 flex-1 bg-transparent font-mono text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleRunCommand}
              disabled={!cmdInput.trim() || runningCmd}
              aria-label="Executar comando"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#C83249] px-3.5 text-xs font-semibold text-white hover:bg-[#D84158] disabled:opacity-40"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Rodar</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: EDITOR & PUBLICADOS */}
      {subMode === 'editor' && (
        <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[230px_minmax(0,1fr)]">
          <div className="loid-glass flex max-h-48 flex-col rounded-2xl p-3 md:max-h-none">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Nome do novo arquivo"
                value={newFilename}
                onChange={(e) => setNewFilename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFile();
                }}
                placeholder="novo.html"
                className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreateFile}
                aria-label="Criar arquivo"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#C83249] text-white hover:bg-[#D84158]"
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
                      ? 'bg-[#C83249]/22 text-[#F3F2F4]'
                      : 'text-[#D8D8E0] hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFile(f.id);
                      setShowPreview(true);
                    }}
                    className="min-w-0 flex-1 truncate text-left font-medium"
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveFiles(files.filter((x) => x.id !== f.id))}
                    aria-label={`Excluir ${f.name}`}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded text-[#9693A0] hover:text-[#E05267]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="loid-glass-elevated flex min-h-0 flex-col overflow-hidden rounded-2xl">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-[#F3F2F4]">
                    <span className="truncate">{activeFile.name}</span>
                    <span className="shrink-0 text-[11px] text-[#E05267]">· {activeFile.language}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isHtmlPreviewable && (
                      <button
                        type="button"
                        onClick={() => setShowPreview((p) => !p)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] hover:bg-[#191923]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#E05267]" />
                        <span>{showPreview ? 'Código' : 'Preview'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadFile}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] hover:bg-[#191923]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar</span>
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {showPreview && isHtmlPreviewable ? (
                    isPlayableGameArtifact(activeFile.name, activeFile.language, activeFile.content) ? (
                      <GameArcadePlayer
                        filename={activeFile.name}
                        code={activeFile.content}
                        onShowCode={() => setShowPreview(false)}
                        onDownload={handleDownloadFile}
                      />
                    ) : (
                      <WebsitePreviewCard
                        filename={activeFile.name}
                        code={activeFile.content}
                        onShowCode={() => setShowPreview(false)}
                      />
                    )
                  ) : (
                    <textarea
                      aria-label={`Código de ${activeFile.name}`}
                      value={activeFile.content}
                      onChange={(e) => handleUpdateContent(e.target.value)}
                      spellCheck={false}
                      className="h-full min-h-[260px] w-full resize-none bg-[#08080C] p-4 font-mono text-xs leading-relaxed text-[#F3F2F4] focus:outline-none"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 border-t border-white/[0.08] p-2.5">
                  <input
                    type="text"
                    value={editPrompt}
                    onChange={(e) => setEditPrompt(e.target.value)}
                    placeholder={`Pedir para o LOID editar ${activeFile.name}…`}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!editPrompt.trim()}
                    onClick={() => {
                      onAskLoidToEdit(activeFile, editPrompt.trim());
                      setEditPrompt('');
                    }}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#C83249] px-3.5 text-xs font-semibold text-white hover:bg-[#D84158] disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Editar com IA</span>
                    <span className="sm:hidden">Editar</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="m-auto p-8 text-center text-xs text-[#9693A0]">
                Crie ou selecione um arquivo à esquerda ou gere um site/jogo nas abas acima.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
