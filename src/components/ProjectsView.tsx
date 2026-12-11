import { FolderKanban, MessageSquarePlus, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { useState } from 'react';
import type { Conversation, ProjectItem } from '../types/chat';
import { makeId } from '../utils/chatLogic';

interface ProjectsViewProps {
  projects: ProjectItem[];
  conversations: Conversation[];
  activeProjectId: string | null;
  onSaveProjects: (next: ProjectItem[]) => void;
  onSelectProject: (projectId: string | null) => void;
  onStartChatInProject: (projectId: string) => void;
  onOpenConversation: (convId: string) => void;
}

export function ProjectsView({
  projects,
  conversations,
  activeProjectId,
  onSaveProjects,
  onSelectProject,
  onStartChatInProject,
  onOpenConversation,
}: ProjectsViewProps) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instruction, setInstruction] = useState('');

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
    if (activeProjectId === id) onSelectProject(null);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 loid-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#ff7c89]">
            LOID WORKSPACE
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-white sm:text-2xl">Projetos</h2>
          <p className="mt-1 text-xs text-[#9591a0]">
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
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#f04455] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#ff5666]"
        >
          <Plus className="h-4 w-4" />
          <span>Novo projeto</span>
        </button>
      </div>

      {(creating || editingId) && (
        <div className="mt-5 rounded-2xl border border-[#f04455]/35 bg-[#13131c] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {editingId ? 'Editar projeto' : 'Criar novo projeto'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Cancelar"
              className="grid h-8 w-8 place-items-center rounded-lg text-[#9b96a4] hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="proj-name" className="block text-xs font-medium text-[#dfdbe6]">
                Nome do projeto
              </label>
              <input
                id="proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: App Delivery React, Roteiros de Filmes, Bot WhatsApp…"
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#0b0b10] px-3 text-sm text-white placeholder:text-[#6f6b78] focus:border-[#f04455] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-desc" className="block text-xs font-medium text-[#dfdbe6]">
                Descrição curta
              </label>
              <input
                id="proj-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Resumo rápido do objetivo deste projeto"
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#0b0b10] px-3 text-sm text-white placeholder:text-[#6f6b78] focus:border-[#f04455] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-instr" className="block text-xs font-medium text-[#dfdbe6]">
                Instruções permanentes para o LOID neste projeto
              </label>
              <textarea
                id="proj-instr"
                rows={3}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Ex.: Sempre responda em TypeScript com Tailwind CSS e explique as decisões de arquitetura."
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#0b0b10] p-3 text-sm text-white placeholder:text-[#6f6b78] focus:border-[#f04455] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="h-9 rounded-xl border border-white/[0.1] px-3.5 text-xs font-medium text-[#c5c1cc] hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!name.trim()}
                onClick={handleSave}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#f04455] px-4 text-xs font-semibold text-white hover:bg-[#ff5666] disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{editingId ? 'Salvar alterações' : 'Criar projeto'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-white/[0.08] bg-[#101017] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f04455]/14 text-[#ff7381]">
            <FolderKanban className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-bold text-white">Nenhum projeto criado ainda</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9591a0]">
            Projetos mantêm regras próprias e agrupam suas conversas de código, filmes, pesquisas ou estudos no mesmo lugar.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {projects.map((proj) => {
            const linkedConvs = conversations.filter((c) => c.projectId === proj.id);
            const isActive = activeProjectId === proj.id;
            return (
              <div
                key={proj.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                  isActive
                    ? 'border-[#f04455]/55 bg-[#18131a]'
                    : 'border-white/[0.08] bg-[#111119] hover:border-white/[0.16]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-white">{proj.name}</h3>
                        {isActive && (
                          <span className="rounded-md bg-[#f04455]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#ff939d]">
                            Ativo
                          </span>
                        )}
                      </div>
                      {proj.description && (
                        <p className="mt-1 text-xs text-[#9b96a6]">{proj.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(proj)}
                        aria-label={`Editar ${proj.name}`}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#9591a0] hover:bg-white/[0.08] hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        aria-label={`Excluir ${proj.name}`}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#9591a0] hover:bg-[#f04455]/15 hover:text-[#ff8591]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {proj.instruction && (
                    <p className="mt-2.5 line-clamp-2 rounded-xl border border-white/[0.06] bg-[#0a0a0f] px-3 py-2 text-[11px] text-[#b8b3c4]">
                      {proj.instruction}
                    </p>
                  )}

                  {linkedConvs.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-medium text-[#7f7b8a]">
                        Chats recentes ({linkedConvs.length})
                      </p>
                      {linkedConvs.slice(0, 2).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onOpenConversation(c.id)}
                          className="block w-full truncate rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-left text-xs text-[#d6d2df] hover:bg-white/[0.08]"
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
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f04455] px-3 text-xs font-semibold text-white hover:bg-[#ff5666]"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>Novo chat no projeto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectProject(isActive ? null : proj.id)}
                    className="h-9 rounded-xl border border-white/[0.1] px-3 text-xs font-medium text-[#d6d2df] hover:bg-white/[0.06]"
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
