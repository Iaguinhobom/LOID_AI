import {
  BookOpen,
  Check,
  FolderKanban,
  MessageSquarePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type {
  Conversation,
  ProjectItem,
  ProjectKnowledgeCategory,
  ProjectKnowledgeDoc,
} from '../types/chat';
import { makeId } from '../utils/chatLogic';
import { chunkDocument } from '../utils/projectKnowledge';

interface ProjectsViewProps {
  projects: ProjectItem[];
  conversations: Conversation[];
  knowledgeDocs?: ProjectKnowledgeDoc[];
  activeProjectId: string | null;
  onSaveProjects: (next: ProjectItem[]) => void;
  onSaveKnowledgeDocs?: (next: ProjectKnowledgeDoc[]) => void;
  onSelectProject: (projectId: string | null) => void;
  onStartChatInProject: (projectId: string) => void;
  onOpenConversation: (convId: string) => void;
}

export function ProjectsView({
  projects,
  conversations,
  knowledgeDocs = [],
  activeProjectId,
  onSaveProjects,
  onSaveKnowledgeDocs,
  onSelectProject,
  onStartChatInProject,
  onOpenConversation,
}: ProjectsViewProps) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instruction, setInstruction] = useState('');

  // Project Knowledge Base state
  const [kbOpenProjectId, setKbOpenProjectId] = useState<string | null>(null);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState<ProjectKnowledgeCategory>('doc');
  const [kbContent, setKbContent] = useState('');

  const resetForm = () => {
    setCreating(false);
    setEditingId(null);
    setName('');
    setDescription('');
    setInstruction('');
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const now = Date.now();
    if (editingId) {
      onSaveProjects(
        projects.map((p) =>
          p.id === editingId
            ? {
                ...p,
                name: cleanName.slice(0, 60),
                description: description.trim().slice(0, 180),
                instruction: instruction.trim().slice(0, 2000),
                updatedAt: now,
              }
            : p
        )
      );
      resetForm();
      return;
    }

    const fresh: ProjectItem = {
      id: makeId('proj'),
      name: cleanName.slice(0, 60),
      description: description.trim().slice(0, 180),
      instruction: instruction.trim().slice(0, 2000),
      createdAt: now,
      updatedAt: now,
    };
    onSaveProjects([fresh, ...projects]);
    onSelectProject(fresh.id);
    resetForm();
  };

  const handleStartEdit = (proj: ProjectItem) => {
    setCreating(false);
    setEditingId(proj.id);
    setName(proj.name);
    setDescription(proj.description);
    setInstruction(proj.instruction);
  };

  const handleDelete = (id: string) => {
    onSaveProjects(projects.filter((p) => p.id !== id));
    if (onSaveKnowledgeDocs) {
      onSaveKnowledgeDocs(knowledgeDocs.filter((d) => d.projectId !== id));
    }
    if (activeProjectId === id) onSelectProject(null);
  };

  const handleAddKnowledgeDoc = (projectId: string) => {
    if (!onSaveKnowledgeDocs) return;
    const cleanTitle = kbTitle.trim();
    const cleanContent = kbContent.trim();
    if (!cleanTitle || !cleanContent) return;
    const now = Date.now();
    const doc: ProjectKnowledgeDoc = {
      id: makeId('kdoc'),
      projectId,
      title: cleanTitle.slice(0, 90),
      category: kbCategory,
      content: cleanContent.slice(0, 24000),
      summary: cleanContent.slice(0, 140),
      tags: [],
      chunkCount: chunkDocument(cleanContent).length,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    onSaveKnowledgeDocs([doc, ...knowledgeDocs]);
    setKbTitle('');
    setKbContent('');
  };

  const handleToggleKnowledgeDoc = (docId: string) => {
    if (!onSaveKnowledgeDocs) return;
    onSaveKnowledgeDocs(
      knowledgeDocs.map((d) =>
        d.id === docId ? { ...d, active: d.active === false, updatedAt: Date.now() } : d
      )
    );
  };

  const handleDeleteKnowledgeDoc = (docId: string) => {
    if (!onSaveKnowledgeDocs) return;
    onSaveKnowledgeDocs(knowledgeDocs.filter((d) => d.id !== docId));
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 loid-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#F3F2F4] sm:text-2xl">Projetos</h2>
          <p className="mt-1 text-xs text-[#9693A0]">
            Organize instruções, contextos dedicados e conversas por tema.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setName('');
            setDescription('');
            setInstruction('');
            setCreating(true);
          }}
          className="loid-liquid-accent inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>Novo projeto</span>
        </button>
      </div>

      <AnimatePresence initial={false}>
      {(creating || editingId) && (
        <motion.div
          key="project-editor-card"
          initial={{ opacity: 0, y: -10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.985 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="loid-glass-card mt-5 rounded-2xl border-[#C83249]/40 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#F3F2F4]">
              {editingId ? 'Editar projeto' : 'Criar novo projeto'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Cancelar"
              className="loid-liquid-btn grid h-9 w-9 place-items-center rounded-lg text-[#9693A0] hover:text-[#F3F2F4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="proj-name" className="block text-xs font-medium text-[#D8D8E0]">
                Nome do projeto
              </label>
              <input
                id="proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: App Delivery React, Roteiros de Filmes, Bot WhatsApp…"
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-desc" className="block text-xs font-medium text-[#D8D8E0]">
                Descrição curta
              </label>
              <input
                id="proj-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Resumo rápido do objetivo deste projeto"
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-instr" className="block text-xs font-medium text-[#D8D8E0]">
                Instruções permanentes para o LOID neste projeto
              </label>
              <textarea
                id="proj-instr"
                rows={3}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Ex.: Sempre responda em TypeScript com Tailwind CSS e explique as decisões de arquitetura."
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#08080C] p-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="loid-liquid-btn h-10 rounded-xl px-4 text-xs font-medium text-[#D8D8E0] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!name.trim()}
                onClick={handleSave}
                className="loid-liquid-accent inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{editingId ? 'Salvar alterações' : 'Criar projeto'}</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {projects.length === 0 ? (
        <div className="loid-empty loid-glass-card mt-8 flex flex-col items-center rounded-2xl px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#C83249]/15 text-[#E05267]">
            <FolderKanban className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-bold text-[#F3F2F4]">Nenhum projeto criado ainda</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9693A0]">
            Projetos mantêm regras próprias e agrupam suas conversas de código, filmes, pesquisas ou estudos no mesmo lugar.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {projects.map((proj) => {
            const linkedConvs = conversations.filter((c) => c.projectId === proj.id);
            const projDocs = knowledgeDocs.filter((d) => d.projectId === proj.id);
            const kbOpen = kbOpenProjectId === proj.id;
            const isActive = activeProjectId === proj.id;
            return (
              <div
                key={proj.id}
                className={`flex flex-col justify-between rounded-2xl p-4 transition-all ${
                  isActive
                    ? 'loid-glass-card border-[#C83249]/60 shadow-[0_0_24px_rgba(200,50,73,0.12)]'
                    : 'loid-glass-card hover:border-white/[0.18]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-[#F3F2F4]">{proj.name}</h3>
                        {isActive && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#E05267]">
                            · Ativo
                          </span>
                        )}
                      </div>
                      {proj.description && (
                        <p className="mt-1 text-xs text-[#9693A0]">{proj.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {onSaveKnowledgeDocs && (
                        <button
                          type="button"
                          onClick={() => setKbOpenProjectId(kbOpen ? null : proj.id)}
                          aria-expanded={kbOpen}
                          aria-label={`Base de conhecimento de ${proj.name}`}
                          className={`inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[11px] font-medium ${
                            kbOpen ? 'loid-liquid-accent text-white' : 'loid-liquid-btn text-[#D8D8E0]'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#E05267]" />
                          <span>Base ({projDocs.length})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStartEdit(proj)}
                        aria-label={`Editar ${proj.name}`}
                        className="loid-liquid-btn grid h-9 w-9 place-items-center rounded-lg text-[#9693A0] hover:text-[#F3F2F4]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        aria-label={`Excluir ${proj.name}`}
                        className="loid-liquid-btn grid h-9 w-9 place-items-center rounded-lg text-[#9693A0] hover:text-[#E05267]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {proj.instruction && (
                    <p className="mt-2.5 line-clamp-2 rounded-xl border border-white/[0.07] bg-[#08080C] px-3 py-2 text-[11px] text-[#D8D8E0]">
                      {proj.instruction}
                    </p>
                  )}

                  {kbOpen && onSaveKnowledgeDocs && (
                    <div className="mt-3 space-y-2 rounded-xl border border-white/[0.09] bg-[#08080C] p-3">
                      <p className="text-[11px] font-bold text-[#F3F2F4]">
                        Base de Conhecimento &amp; Recuperação Contextual
                      </p>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={kbTitle}
                          onChange={(e) => setKbTitle(e.target.value)}
                          placeholder="Título do documento/regra"
                          className="h-8 rounded-lg border border-white/[0.1] bg-[#101017] px-2 text-xs text-white focus:outline-none"
                        />
                        <select
                          aria-label="Categoria do documento"
                          value={kbCategory}
                          onChange={(e) => setKbCategory(e.target.value as ProjectKnowledgeCategory)}
                          className="h-8 rounded-lg border border-white/[0.1] bg-[#101017] px-2 text-xs text-white focus:outline-none"
                        >
                          <option value="doc">Documentação</option>
                          <option value="spec">Especificação</option>
                          <option value="decision">Decisão Arquitetural</option>
                          <option value="code">Trecho de Código</option>
                          <option value="reference">Referência</option>
                          <option value="summary">Resumo</option>
                        </select>
                      </div>
                      <textarea
                        rows={3}
                        value={kbContent}
                        onChange={(e) => setKbContent(e.target.value)}
                        placeholder="Cole notas técnicas, decisões ou trechos. O LOID envia apenas os trechos relevantes em cada pergunta..."
                        className="w-full rounded-lg border border-white/[0.1] bg-[#101017] p-2 text-xs text-white focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#9693A0]">
                          {kbContent.trim() ? `${chunkDocument(kbContent).length} trechos detectados` : 'Trechos automáticos'}
                        </span>
                        <button
                          type="button"
                          disabled={!kbTitle.trim() || !kbContent.trim()}
                          onClick={() => handleAddKnowledgeDoc(proj.id)}
                          className="loid-liquid-accent inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-white disabled:opacity-45"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Adicionar à Base</span>
                        </button>
                      </div>

                      {projDocs.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {projDocs.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#101017] px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-[#F3F2F4]">
                                    {doc.title}{' '}
                                    <span className="font-normal text-[#9693A0]">
                                      · {doc.category} ({doc.chunkCount ?? chunkDocument(doc).length} trechos)
                                    </span>
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleKnowledgeDoc(doc.id)}
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      doc.active !== false
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-white/[0.06] text-[#9693A0]'
                                    }`}
                                  >
                                    {doc.active !== false ? 'No Contexto' : 'Pausado'}
                                  </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteKnowledgeDoc(doc.id)}
                                  aria-label={`Remover documento ${doc.title}`}
                                  className="grid h-6 w-6 place-items-center text-[#9693A0] hover:text-[#E05267]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {linkedConvs.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-medium text-[#9693A0]">
                        Chats recentes ({linkedConvs.length})
                      </p>
                      {linkedConvs.slice(0, 2).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onOpenConversation(c.id)}
                          className="loid-liquid-btn block w-full truncate rounded-lg px-2.5 py-2 text-left text-xs text-[#D8D8E0] hover:text-[#F3F2F4]"
                        >
                          {c.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-white/[0.07] pt-3">
                  <button
                    type="button"
                    onClick={() => onStartChatInProject(proj.id)}
                    className="loid-liquid-accent inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>Novo chat no projeto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectProject(isActive ? null : proj.id)}
                    className="loid-liquid-btn h-10 rounded-xl px-3.5 text-xs font-medium text-[#D8D8E0] hover:text-white"
                  >
                    {isActive ? 'Desativar' : 'Ativar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
