const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="m18 6-12 12M6 6l12 12"/>',
  "message-square": '<path d="M21 15a4 4 0 0 1-4 4H7l-4 2V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
  "trash-2": '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
  sparkles: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1L19 14Z"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1a2 2 0 0 1-2.8 2.8l-.1-.1a2 2 0 0 0-3.4 1.4v.2a2 2 0 0 1-4 0v-.2a2 2 0 0 0-3.4-1.4l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a2 2 0 0 0-1.4-3.4h-.2a2 2 0 0 1 0-4h.2a2 2 0 0 0 1.4-3.4l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a2 2 0 0 0 3.4-1.4v-.2a2 2 0 0 1 4 0v.2a2 2 0 0 0 3.4 1.4l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a2 2 0 0 0 1.4 3.4h.2a2 2 0 0 1 0 4h-.2a2 2 0 0 0-1.4 3.4Z"/>',
  "settings-2": '<path d="M20 7h-9M14 17H5M17 3v8M7 13v8"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>',
  "sliders-horizontal": '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', lightbulb: '<path d="M9 18h6m-5 4h4m-5-8a6 6 0 1 1 6 0c-.8.6-1 1.2-1 2h-4c0-.8-.2-1.4-1-2Z"/>',
  "code-2": '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6m6-16-4 20"/>',
  "graduation-cap": '<path d="m2 10 10-5 10 5-10 5-10-5Z"/><path d="M6 12v5c3.5 3 8.5 3 12 0v-5m4-2v6"/>',
  "scan-search": '<path d="M3 7V5a2 2 0 0 1 2-2h2m12 0h2a2 2 0 0 1 2 2v2M3 17v2a2 2 0 0 0 2 2h2m12 0h2a2 2 0 0 0 2-2v-2"/><circle cx="11" cy="11" r="3"/><path d="m20 20-3-3"/>',
  "arrow-up-right": '<path d="M7 17 17 7M7 7h10v10"/>', "shield-check": '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  "arrow-up": '<path d="m5 12 7-7 7 7M12 19V5"/>', "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "brain-circuit": '<path d="M12 18V5m0 13a4 4 0 1 1-4-4m4 4a4 4 0 1 0 4-4M8 14V7a3 3 0 1 0-3 3m11 4V7a3 3 0 1 1 3 3M8 7a4 4 0 0 1 8 0"/><path d="M12 5a3 3 0 1 0-3-3m6 3a3 3 0 1 1 3-3"/>',
  "lock-keyhole": '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  "log-out": '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>', copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  rotate: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};

document.querySelectorAll('[data-icon]').forEach((el) => {
  const name = el.dataset.icon;
  if (ICONS[name]) el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
});

const $ = (selector) => document.querySelector(selector);
const els = {
  sidebar: $('#sidebar'), backdrop: $('#sidebarBackdrop'), openSidebar: $('#openSidebar'), closeSidebar: $('#closeSidebar'),
  newChat: $('#newChatBtn'), history: $('#historyList'), welcome: $('#welcomeScreen'), messages: $('#messageList'),
  input: $('#messageInput'), send: $('#sendBtn'), char: $('#charCounter'), typing: $('#typingRow'),
  pill: $('#connectionPill'), connectionText: $('#connectionText'), workspaceStatus: $('#workspaceStatus'), workspaceLed: $('#workspaceLed'),
  modelSelect: $('#modelSelect'), modelCount: $('#modelCount'), pageTitle: $('#pageTitle'),
  gate: $('#gateOverlay'), gateTitle: $('#gateTitle'), gateDescription: $('#gateDescription'), gateContent: $('#gateContent'), gateKicker: $('#gateKicker'),
  settings: $('#settingsOverlay'), settingsModels: $('#settingsModels'), toastRegion: $('#toastRegion'),
};

const HISTORY_KEY = 'loid_ai_history_v1';
let conversations = loadHistory();
let activeId = null;
let models = [];
let authenticated = false;
let configured = false;
let backendAvailable = false;
let sending = false;
let currentMode = 'setup';
const PREVIEW_MODE = new URLSearchParams(location.search).get('preview') === '1';

function loadHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages)) : [];
  } catch { return []; }
}
function saveHistory() {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(conversations.slice(0, 40))); }
  catch { toast('Não foi possível salvar o histórico neste navegador.', 'error'); }
}
function makeId() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function activeConversation() { return conversations.find((item) => item.id === activeId) || null; }
function setConnection(ready, label) {
  els.pill.classList.toggle('ready', Boolean(ready));
  els.connectionText.textContent = label;
  els.workspaceStatus.textContent = label;
  els.workspaceLed.classList.toggle('ready', Boolean(ready));
}
function toast(message, type = '') {
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  els.toastRegion.append(node);
  setTimeout(() => node.remove(), 3600);
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function renderMarkdown(source) {
  // Renderizador pequeno e escapado: cobre os formatos mais comuns sem executar HTML remoto.
  let text = escapeHTML(source).replace(/\r\n/g, '\n');
  const blocks = [];
  text = text.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_match, lang, code) => {
    const token = `\u0000BLOCK${blocks.length}\u0000`;
    blocks.push(`<pre><code>${code.replace(/\n$/, '')}</code></pre>`);
    return token;
  });
  text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>').replace(/^## (.+)$/gm, '<h2>$1</h2>').replace(/^# (.+)$/gm, '<h1>$1</h1>');
  text = text.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  const lines = text.split('\n');
  const output = [];
  let paragraph = [];
  let list = null;
  const flushParagraph = () => { if (paragraph.length) { output.push(`<p>${paragraph.join('<br>')}</p>`); paragraph = []; } };
  const flushList = () => { if (list) { output.push(`</${list}>`); list = null; } };
  for (const line of lines) {
    const ul = /^\s*[-*]\s+(.+)$/.exec(line);
    const ol = /^\s*\d+\.\s+(.+)$/.exec(line);
    if (ul || ol) {
      flushParagraph();
      const type = ul ? 'ul' : 'ol';
      if (list !== type) { flushList(); output.push(`<${type}>`); list = type; }
      output.push(`<li>${(ul || ol)[1]}</li>`);
    } else if (!line.trim()) { flushParagraph(); flushList(); }
    else if (/^<(h[1-3]|blockquote)\b/.test(line) || /^\u0000BLOCK\d+\u0000$/.test(line)) { flushParagraph(); flushList(); output.push(line); }
    else { flushList(); paragraph.push(line); }
  }
  flushParagraph(); flushList();
  let result = output.join('');
  blocks.forEach((block, index) => { result = result.replace(`\u0000BLOCK${index}\u0000`, block); });
  return result;
}

function createMessageNode(message, index, conversation) {
  const row = document.createElement('article');
  row.className = `message-row ${message.role}${message.isError ? ' message-error' : ''}`;
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = message.role === 'assistant' ? 'L' : 'I';
  const content = document.createElement('div');
  content.className = 'message-content';
  const author = document.createElement('div');
  author.className = 'message-author';
  author.innerHTML = message.role === 'assistant' ? 'LOID AI <small>assistente</small>' : 'Você <small>mensagem</small>';
  const text = document.createElement('div');
  text.className = 'message-text';
  text.innerHTML = renderMarkdown(message.content || '');
  content.append(author, text);
  if (message.role === 'assistant') {
    const actions = document.createElement('div');
    actions.className = 'message-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.innerHTML = `<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></span>Copiar`;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(message.content); toast('Resposta copiada.', 'success'); }
      catch { toast('Não foi possível copiar automaticamente.', 'error'); }
    });
    actions.append(copy);
    if (index === conversation.messages.length - 1 && !sending) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.innerHTML = `<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></svg></span>Tentar novamente`;
      retry.addEventListener('click', () => retryLast());
      actions.append(retry);
    }
    content.append(actions);
  }
  row.append(avatar, content);
  return row;
}

function renderConversation() {
  const conversation = activeConversation();
  els.messages.replaceChildren();
  const hasMessages = Boolean(conversation?.messages?.length);
  els.welcome.classList.toggle('hidden', hasMessages);
  els.messages.classList.toggle('hidden', !hasMessages);
  if (!hasMessages) {
    els.pageTitle.textContent = 'Novo chat';
    return;
  }
  els.pageTitle.textContent = conversation.title || 'Conversa';
  conversation.messages.forEach((message, index) => els.messages.append(createMessageNode(message, index, conversation)));
  requestAnimationFrame(() => { els.messages.scrollTop = els.messages.scrollHeight; });
}

function renderHistory() {
  els.history.replaceChildren();
  if (!conversations.length) {
    const empty = document.createElement('div'); empty.className = 'history-empty'; empty.textContent = 'Suas conversas aparecerão aqui.'; els.history.append(empty); return;
  }
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 25);
  sorted.forEach((conversation) => {
    const row = document.createElement('div'); row.className = `history-item ${conversation.id === activeId ? 'selected' : ''}`;
    const icon = document.createElement('span'); icon.className = 'icon'; icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M21 15a4 4 0 0 1-4 4H7l-4 2V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg>`;
    const title = document.createElement('button'); title.type = 'button'; title.className = 'history-title'; title.textContent = conversation.title || 'Nova conversa'; title.addEventListener('click', () => { activeId = conversation.id; renderHistory(); renderConversation(); closeSidebar(); });
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'history-remove'; remove.title = 'Excluir conversa'; remove.innerHTML = `<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></span>`;
    remove.addEventListener('click', (event) => { event.stopPropagation(); conversations = conversations.filter((item) => item.id !== conversation.id); if (activeId === conversation.id) activeId = null; saveHistory(); renderHistory(); renderConversation(); });
    row.append(icon, title, remove); els.history.append(row);
  });
}

function updateComposer() {
  const value = els.input.value;
  els.send.disabled = !value.trim() || sending || !authenticated || !backendAvailable || !models.length;
  els.char.textContent = value.length ? `${value.length.toLocaleString('pt-BR')}/16.000` : '';
  els.input.style.height = 'auto';
  els.input.style.height = `${Math.min(els.input.scrollHeight, 190)}px`;
}

function newChat() {
  activeId = null;
  els.input.value = '';
  renderHistory(); renderConversation(); updateComposer();
  els.input.focus(); closeSidebar();
}

function ensureConversation(firstText) {
  let conversation = activeConversation();
  if (!conversation) {
    conversation = { id: makeId(), title: firstText.slice(0, 42) + (firstText.length > 42 ? '…' : ''), messages: [], model: els.modelSelect.value, createdAt: Date.now(), updatedAt: Date.now() };
    conversations.unshift(conversation); activeId = conversation.id;
  }
  return conversation;
}

async function sendMessage(textOverride = null) {
  if (sending || !authenticated || !backendAvailable || !models.length) return;
  const text = String(textOverride ?? els.input.value).trim();
  if (!text) return;
  if (text.length > 16000) { toast('A mensagem ultrapassa o limite de 16.000 caracteres.', 'error'); return; }
  const conversation = ensureConversation(text);
  conversation.model = els.modelSelect.value || models[0].id;
  conversation.messages.push({ role: 'user', content: text });
  conversation.updatedAt = Date.now();
  els.input.value = '';
  updateComposer(); saveHistory(); renderHistory(); renderConversation();
  await requestAssistant(conversation);
}

async function requestAssistant(conversation) {
  sending = true; updateComposer();
  els.typing.classList.remove('hidden');
  els.typing.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  try {
    const messages = conversation.messages.slice(-32).map(({ role, content }) => ({ role, content }));
    const response = await fetch('/api/chat', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: conversation.model, messages }) });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { authenticated = false; showLoginGate(); throw new Error('Sua sessão expirou. Entre novamente.'); }
    if (!response.ok) throw new Error(data.error || `Falha na solicitação (HTTP ${response.status}).`);
    conversation.messages.push({ role: 'assistant', content: String(data.content || '') });
    conversation.updatedAt = Date.now();
    saveHistory();
  } catch (error) {
    if (error.message !== 'Sua sessão expirou. Entre novamente.') {
      const message = error.message || 'Não foi possível obter uma resposta.';
      conversation.messages.push({ role: 'assistant', content: `Não consegui gerar uma resposta: ${message}`, isError: true });
      conversation.updatedAt = Date.now();
      saveHistory();
      toast(message, 'error');
    }
  } finally {
    sending = false; els.typing.classList.add('hidden');
    renderHistory(); renderConversation(); updateComposer();
  }
}

async function retryLast() {
  if (sending || !authenticated || !backendAvailable) return;
  const conversation = activeConversation();
  if (!conversation || !conversation.messages.length) return;
  if (conversation.messages.at(-1).role === 'assistant') conversation.messages.pop();
  if (conversation.messages.at(-1)?.role !== 'user') return;
  await requestAssistant(conversation);
}

function showGate(title, description, contentHTML, kicker = 'PRIME INTELLIGENCE') {
  els.gateTitle.textContent = title;
  els.gateDescription.textContent = description;
  els.gateKicker.textContent = kicker;
  els.gateContent.innerHTML = contentHTML;
  els.gate.classList.remove('hidden');
  els.gateClose.classList.add('hidden');
}
function showSetupGate() {
  currentMode = 'setup';
  showGate('Seu ambiente está quase pronto', 'O site já está instalado, mas falta configurar as credenciais de acesso e pelo menos um provedor de IA no servidor.', `
    <div class="setup-box"><strong>Configuração necessária</strong><p>Adicione três Secrets no Cloudflare Worker. As chaves ficam no servidor e nunca são enviadas para o navegador.</p><code>APP_ACCESS_PASSWORD
SESSION_SECRET
PROVIDERS_JSON</code><p>O arquivo README do pacote explica como configurar cada um, inclusive a API NabeesTech que você compartilhou.</p></div>
    <div class="setup-note">Esta é uma tela de preparação. Nenhuma API foi chamada e nenhuma chave foi solicitada aqui.</div>`, 'AMBIENTE NÃO CONFIGURADO');
  setConnection(false, 'Configuração pendente');
  backendAvailable = false; authenticated = false; updateComposer();
}
function showLoginGate(error = '') {
  currentMode = 'login';
  showGate('Entre no seu espaço', 'A LOID AI está pronta. Informe a senha de acesso definida pelo administrador.', `
    <form class="gate-form" id="loginForm"><label for="accessPassword">Senha de acesso</label><input id="accessPassword" name="password" type="password" autocomplete="current-password" placeholder="Digite sua senha" required><button class="primary-button" type="submit">Entrar na LOID AI</button><div class="gate-error" id="gateError">${escapeHTML(error)}</div></form>`, 'ACESSO PROTEGIDO');
  setConnection(false, 'Aguardando acesso');
  const form = $('#loginForm');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('#accessPassword'); const button = form.querySelector('button'); const errorNode = $('#gateError');
    button.disabled = true; button.textContent = 'Entrando…'; errorNode.textContent = '';
    try {
      const response = await fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: input.value }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Não foi possível entrar.');
      authenticated = true; els.gate.classList.add('hidden'); await loadModels(); setConnection(true, 'Conectado'); updateComposer(); renderHistory();
    } catch (error) { errorNode.textContent = error.message; }
    finally { button.disabled = false; button.textContent = 'Entrar na LOID AI'; input.value = ''; }
  });
  backendAvailable = true; authenticated = false; updateComposer();
  setTimeout(() => $('#accessPassword')?.focus(), 30);
}

async function loadModels() {
  try {
    const response = await fetch('/api/models', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os modelos.');
    models = Array.isArray(data.models) ? data.models : [];
    els.modelSelect.replaceChildren();
    models.forEach((model) => { const option = document.createElement('option'); option.value = model.id; option.textContent = model.name; els.modelSelect.append(option); });
    els.modelCount.textContent = String(models.length);
    if (models.length) { els.modelSelect.value = models[0].id; backendAvailable = true; }
    else { backendAvailable = false; toast('Nenhum modelo está habilitado no servidor.', 'error'); }
    renderSettingsModels(); updateComposer();
  } catch (error) {
    backendAvailable = false; models = []; updateComposer(); toast(error.message, 'error');
  }
}

function renderSettingsModels() {
  els.settingsModels.replaceChildren();
  if (!models.length) { const placeholder = document.createElement('div'); placeholder.className = 'settings-placeholder'; placeholder.textContent = 'Nenhum modelo conectado.'; els.settingsModels.append(placeholder); return; }
  models.forEach((model) => {
    const row = document.createElement('div'); row.className = 'model-setting-row';
    const orb = document.createElement('div'); orb.className = 'model-setting-orb'; orb.innerHTML = '<span class="icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/></svg></span>';
    const copy = document.createElement('div'); copy.className = 'model-setting-copy';
    const name = document.createElement('strong'); name.textContent = model.name;
    const desc = document.createElement('small'); desc.textContent = `${model.model} · ${model.description || 'Modelo conectado'}`;
    const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = 'CONECTADO';
    copy.append(name, desc); row.append(orb, copy, tag); els.settingsModels.append(row);
  });
}

async function initialize() {
  if (PREVIEW_MODE) {
    els.gate.classList.add('hidden');
    els.modelSelect.replaceChildren();
    const option = document.createElement('option'); option.value = ''; option.textContent = 'API ainda não conectada'; els.modelSelect.append(option);
    els.modelCount.textContent = '0';
    setConnection(false, 'Prévia visual');
    backendAvailable = false; authenticated = false;
    renderHistory(); renderConversation(); updateComposer();
    return;
  }
  try {
    const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error('API indisponível');
    const data = await response.json();
    configured = Boolean(data.configured); authenticated = Boolean(data.authenticated); backendAvailable = true;
    if (!configured) { showSetupGate(); return; }
    if (!authenticated) { showLoginGate(); return; }
    els.gate.classList.add('hidden');
    await loadModels();
    setConnection(models.length > 0, models.length ? 'Modelos conectados' : 'Sem modelos');
  } catch {
    configured = false; backendAvailable = false; showSetupGate();
    els.gateDescription.textContent = 'Não foi possível alcançar o backend. Confira o deploy do Worker e tente atualizar esta página.';
    els.gateContent.innerHTML = '<div class="setup-box"><strong>Backend não encontrado</strong><p>O frontend abriu, mas /api/session não respondeu. Em hospedagem local, rode <code>npm run dev</code> para iniciar também o Worker.</p></div>';
  }
  renderHistory(); renderConversation(); updateComposer();
}

function openSettings() {
  renderSettingsModels(); els.settings.classList.remove('hidden');
}
function closeSettings() { els.settings.classList.add('hidden'); }
function openSidebar() { els.sidebar.classList.add('open'); els.backdrop.classList.add('visible'); }
function closeSidebar() { els.sidebar.classList.remove('open'); els.backdrop.classList.remove('visible'); }

els.newChat.addEventListener('click', newChat);
$('#brandHome').addEventListener('click', (event) => { event.preventDefault(); newChat(); });
$('#chatNav').addEventListener('click', () => { newChat(); });
$('#modelsNav').addEventListener('click', () => { openSettings(); closeSidebar(); });
$('#settingsBtn').addEventListener('click', openSettings);
$('#topSettingsBtn').addEventListener('click', openSettings);
$('#closeSettings').addEventListener('click', closeSettings);
els.settings.addEventListener('click', (event) => { if (event.target === els.settings) closeSettings(); });
$('#openSidebar').addEventListener('click', openSidebar);
$('#closeSidebar').addEventListener('click', closeSidebar);
els.backdrop.addEventListener('click', closeSidebar);
$('#clearHistoryBtn').addEventListener('click', () => { if (!conversations.length) return; if (!confirm('Apagar todas as conversas salvas neste navegador?')) return; conversations = []; activeId = null; saveHistory(); renderHistory(); renderConversation(); toast('Histórico local apagado.', 'success'); });
$('#clearLocalBtn').addEventListener('click', () => { if (!confirm('Apagar todas as conversas salvas neste navegador?')) return; conversations = []; activeId = null; saveHistory(); renderHistory(); renderConversation(); closeSettings(); toast('Histórico local apagado.', 'success'); });
$('#logoutBtn').addEventListener('click', async () => { try { await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }); } catch {} authenticated = false; closeSettings(); showLoginGate(); });

document.querySelectorAll('[data-prompt]').forEach((button) => button.addEventListener('click', () => { els.input.value = button.dataset.prompt || ''; updateComposer(); els.input.focus(); }));
els.input.addEventListener('input', updateComposer);
els.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendMessage(); } });
els.send.addEventListener('click', () => sendMessage());
els.modelSelect.addEventListener('change', () => { const conversation = activeConversation(); if (conversation) { conversation.model = els.modelSelect.value; saveHistory(); } });
document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); newChat(); } if (event.key === 'Escape') { closeSidebar(); closeSettings(); } });

initialize();
