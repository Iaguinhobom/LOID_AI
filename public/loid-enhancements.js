(() => {
  "use strict";

  const KEY_STORE = "loid.user-api-keys.v1";
  const SELECTED_STORE = "loid.selected-api-key.v1";
  const PROFILE_STORE = "loid.profile-name.v1";
  const PROVIDERS = {
    gemini: { label: "Google Gemini", model: "gemini-4-hydrogen" },
    openai: { label: "OpenAI", model: "gpt-4o-mini" },
    openrouter: { label: "OpenRouter", model: "openai/gpt-4o-mini" },
    groq: { label: "Groq", model: "llama-3.3-70b-versatile" },
    deepseek: { label: "DeepSeek", model: "deepseek-chat" },
    mistral: { label: "Mistral", model: "mistral-small-latest" }
  };
  const ENDPOINTS = {
    openai: "https://api.openai.com/v1/chat/completions",
    openrouter: "https://openrouter.ai/api/v1/chat/completions",
    groq: "https://api.groq.com/openai/v1/chat/completions",
    deepseek: "https://api.deepseek.com/chat/completions",
    mistral: "https://api.mistral.ai/v1/chat/completions"
  };

  const safeParse = (value, fallback) => {
    try { return JSON.parse(value); } catch { return fallback; }
  };
  const getKeys = () => {
    const value = safeParse(localStorage.getItem(KEY_STORE) || "[]", []);
    return Array.isArray(value) ? value.filter((item) => item && typeof item.id === "string" && typeof item.apiKey === "string") : [];
  };
  const saveKeys = (keys) => localStorage.setItem(KEY_STORE, JSON.stringify(keys));
  const getSelected = () => localStorage.getItem(SELECTED_STORE) || "loid";
  const selectedKey = () => getKeys().find((item) => item.id === getSelected()) || null;
  const profileName = () => (localStorage.getItem(PROFILE_STORE) || "").trim().slice(0, 48);
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `key-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderApiManager() {
    const title = document.querySelector("#settings-modal-title");
    const dialog = title?.closest('[role="dialog"]');
    const scroller = dialog?.querySelector(".flex-1.space-y-4.overflow-y-auto");
    if (!dialog || !scroller || scroller.querySelector("#loid-api-manager")) return;
    dialog.classList.add("loid-settings-dialog");

    const section = el("section", "loid-panel");
    section.id = "loid-api-manager";
    const heading = el("div", "loid-panel-heading");
    const headingText = el("div");
    headingText.append(el("p", "loid-eyebrow", "CENTRAL DE CONEXÕES"));
    headingText.append(el("h3", "loid-panel-title", "Suas API Keys"));
    headingText.append(el("p", "loid-muted", "Adicione suas próprias chaves e escolha qual usar em cada conversa."));
    heading.append(headingText);
    const count = el("span", "loid-count", `${getKeys().length} salvas`);
    count.id = "loid-api-count";
    heading.append(count);
    section.append(heading);

    const profileWrap = el("div", "loid-field-group");
    profileWrap.append(el("label", "loid-field-label", "Como o LOID deve chamar você?"));
    const profile = el("input", "loid-input");
    profile.id = "loid-profile-name";
    profile.type = "text";
    profile.maxLength = 48;
    profile.autocomplete = "nickname";
    profile.value = profileName();
    profile.placeholder = "Como quer ser chamado";
    profile.addEventListener("change", () => localStorage.setItem(PROFILE_STORE, profile.value.trim().slice(0, 48)));
    profileWrap.append(profile);
    section.append(profileWrap);

    const identity = el("div", "loid-identity-note");
    identity.append(el("strong", "", "Identidade do LOID"));
    identity.append(el("p", "", "O LOID AI é um assistente virtual criado por Iago. Ele deve se apresentar como LOID, ser direto, prestativo, cuidadoso e nunca fingir ser humano."));
    section.append(identity);

    const divider = el("div", "loid-divider");
    section.append(divider);
    section.append(el("h4", "loid-subtitle", "Adicionar API Key"));
    section.append(el("p", "loid-muted", "As chaves pessoais ficam salvas apenas neste navegador. Não use um dispositivo compartilhado."));

    const form = el("div", "loid-api-form");
    const nameField = el("div", "loid-field-group");
    nameField.append(el("label", "loid-field-label", "Nome desta API Key"));
    const nameInput = el("input", "loid-input");
    nameInput.id = "loid-api-name";
    nameInput.type = "text";
    nameInput.maxLength = 48;
    nameInput.placeholder = "Ex.: Gemini pessoal";
    nameField.append(nameInput);

    const providerField = el("div", "loid-field-group");
    providerField.append(el("label", "loid-field-label", "Provedor"));
    const providerSelect = el("select", "loid-input");
    providerSelect.id = "loid-api-provider";
    Object.entries(PROVIDERS).forEach(([value, info]) => {
      const option = el("option", "", info.label);
      option.value = value;
      providerSelect.append(option);
    });
    providerField.append(providerSelect);

    const modelField = el("div", "loid-field-group");
    modelField.append(el("label", "loid-field-label", "ID do modelo"));
    const modelInput = el("input", "loid-input");
    modelInput.id = "loid-api-model";
    modelInput.type = "text";
    modelInput.autocapitalize = "off";
    modelInput.autocomplete = "off";
    modelInput.spellcheck = false;
    modelInput.placeholder = "ID informado pelo provedor";
    modelInput.value = PROVIDERS.gemini.model;
    modelField.append(modelInput);
    providerSelect.addEventListener("change", () => {
      modelInput.value = PROVIDERS[providerSelect.value]?.model || "";
    });

    const keyField = el("div", "loid-field-group loid-full-field");
    keyField.append(el("label", "loid-field-label", "API Key"));
    const keyInput = el("input", "loid-input");
    keyInput.id = "loid-api-secret";
    keyInput.type = "password";
    keyInput.autocomplete = "new-password";
    keyInput.placeholder = "Cole sua chave aqui";
    keyInput.spellcheck = false;
    keyField.append(keyInput);

    form.append(nameField, providerField, modelField, keyField);
    const saveButton = el("button", "loid-primary-button", "Salvar API Key");
    saveButton.type = "button";
    const formStatus = el("p", "loid-form-status", "");
    formStatus.id = "loid-api-form-status";
    saveButton.addEventListener("click", () => {
      const name = nameInput.value.trim().slice(0, 48);
      const apiKey = keyInput.value.trim();
      const provider = providerSelect.value;
      const model = modelInput.value.trim().slice(0, 120);
      if (!name || !apiKey || !model) {
        formStatus.textContent = "Preencha o nome, o modelo e a API Key.";
        formStatus.dataset.state = "error";
        return;
      }
      const keys = getKeys();
      keys.push({ id: newId(), name, provider, model, apiKey, createdAt: Date.now() });
      try {
        saveKeys(keys);
        localStorage.setItem(SELECTED_STORE, keys[keys.length - 1].id);
        nameInput.value = "";
        keyInput.value = "";
        formStatus.textContent = "API Key salva neste navegador.";
        formStatus.dataset.state = "success";
        renderKeyList();
        renderComposerSelector();
      } catch {
        formStatus.textContent = "O armazenamento do navegador está cheio. Remova uma chave antiga.";
        formStatus.dataset.state = "error";
      }
    });
    form.append(saveButton, formStatus);
    section.append(form);

    const listHeading = el("div", "loid-list-heading");
    listHeading.append(el("h4", "loid-subtitle", "Chaves cadastradas"));
    section.append(listHeading);
    const list = el("div", "loid-key-list");
    list.id = "loid-api-key-list";
    section.append(list);

    const note = el("p", "loid-security-note", "A opção “API Key do LOID” usa a chave configurada pelo administrador no Cloudflare. Suas chaves pessoais não são enviadas para o GitHub nem gravadas nos Secrets do servidor; elas são enviadas ao Worker somente quando você usa aquela conexão.");
    section.append(note);

    scroller.append(section);
    renderKeyList();
  }

  function renderKeyList() {
    const list = document.querySelector("#loid-api-key-list");
    if (!list) return;
    list.replaceChildren();
    const keys = getKeys();
    const count = document.querySelector("#loid-api-count");
    if (count) count.textContent = `${keys.length} salvas`;
    if (!keys.length) {
      list.append(el("div", "loid-empty-keys", "Nenhuma chave pessoal adicionada ainda."));
      return;
    }
    keys.forEach((item) => {
      const row = el("div", "loid-key-row");
      const info = el("div", "loid-key-info");
      info.append(el("strong", "loid-key-name", item.name));
      info.append(el("span", "loid-key-provider", `${PROVIDERS[item.provider]?.label || item.provider} · ${item.model}`));
      row.append(info);
      const actions = el("div", "loid-key-actions");
      const use = el("button", "loid-small-button", getSelected() === item.id ? "Em uso" : "Usar");
      use.type = "button";
      use.disabled = getSelected() === item.id;
      use.addEventListener("click", () => {
        localStorage.setItem(SELECTED_STORE, item.id);
        renderKeyList();
        renderComposerSelector();
      });
      const remove = el("button", "loid-remove-button", "Remover");
      remove.type = "button";
      remove.addEventListener("click", () => {
        saveKeys(getKeys().filter((key) => key.id !== item.id));
        if (getSelected() === item.id) localStorage.setItem(SELECTED_STORE, "loid");
        renderKeyList();
        renderComposerSelector();
      });
      actions.append(use, remove);
      row.append(actions);
      list.append(row);
    });
  }

  function renderComposerSelector() {
    const textarea = document.querySelector("#loid-composer-input");
    const imageButton = document.querySelector('button[aria-label="Anexar imagem"]');
    const toolbar = imageButton?.parentElement;
    if (!textarea || !toolbar) return;
    let selector = toolbar.querySelector("#loid-provider-selector");
    if (!selector) {
      selector = el("select", "loid-provider-selector");
      selector.id = "loid-provider-selector";
      selector.setAttribute("aria-label", "Conexão de IA desta conversa");
      selector.title = "Escolha a API desta conversa";
      toolbar.append(selector);
      selector.addEventListener("change", () => {
        localStorage.setItem(SELECTED_STORE, selector.value);
        renderKeyList();
      });
    }
    const current = getSelected();
    selector.replaceChildren();
    const builtin = el("option", "", "API Key do LOID");
    builtin.value = "loid";
    selector.append(builtin);
    getKeys().forEach((key) => {
      const option = el("option", "", key.name);
      option.value = key.id;
      selector.append(option);
    });
    selector.value = getKeys().some((key) => key.id === current) ? current : "loid";
  }

  function installFetchBridge() {
    if (window.__loidFetchBridgeInstalled) return;
    window.__loidFetchBridgeInstalled = true;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
      const url = typeof input === "string" ? input : input?.url || "";
      if (url.includes("/api/chat") && typeof init.body === "string") {
        const body = safeParse(init.body, null);
        if (body && typeof body === "object") {
          const key = selectedKey();
          if (key) {
            body.apiKeyConfig = { provider: key.provider, model: key.model, apiKey: key.apiKey };
          } else {
            delete body.apiKeyConfig;
          }
          const name = profileName();
          const identity = `O criador do LOID AI é Iago. ${name ? `O nome preferido do usuário neste navegador é ${name}.` : "O visitante ainda não informou um nome; não presuma que seja Iago."} Você é o LOID AI, um assistente virtual; seja natural, claro, direto e honesto. Não invente informações pessoais sobre o usuário e não afirme ser humano.`;
          body.customInstruction = [identity, String(body.customInstruction || "").slice(0, 1200)].filter(Boolean).join("\n\n").slice(0, 2000);
          init = { ...init, body: JSON.stringify(body) };
        }
      }
      return originalFetch(input, init);
    };
  }

  let voiceSocket = null;
  let voiceStream = null;
  let audioContext = null;
  let audioSource = null;
  let processor = null;
  let muteGain = null;
  let playbackCursor = 0;
  let voiceReady = false;
  let voiceConnecting = false;
  let voiceLines = [];
  let activeVoiceLines = { user: null, assistant: null };
  let voiceSessionToken = null;
  let voiceResumeHandle = null;
  let voiceManualClose = false;
  let voiceResumeAttempts = 0;
  let voiceReconnectTimer = null;

  function createVoiceModal() {
    if (document.querySelector("#loid-voice-layer")) return;
    const overlay = el("div", "loid-voice-layer");
    overlay.id = "loid-voice-layer";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "loid-voice-title");
    overlay.innerHTML = `
      <div class="loid-voice-panel">
        <div class="loid-voice-top"><div class="loid-voice-brand"><img src="/assets/loid-emblem.svg" alt=""><span>LOID <b>VOICE</b></span></div><button type="button" class="loid-voice-close" id="loid-voice-close" aria-label="Fechar">×</button></div>
        <div class="loid-voice-center"><div class="loid-voice-orb" id="loid-voice-orb"><span></span><i></i></div><p class="loid-voice-status" id="loid-voice-status">Pronto para conversar</p><h2 id="loid-voice-title">Converse com o LOID</h2><p class="loid-voice-description">Voz em tempo real, com respostas faladas e interrupções naturais.</p></div>
        <div class="loid-voice-transcript" id="loid-voice-transcript"><p class="loid-voice-empty">A transcrição aparece aqui durante a conversa.</p></div>
        <div class="loid-voice-controls"><button type="button" class="loid-voice-start" id="loid-voice-start"><span>●</span> Iniciar conversa</button><button type="button" class="loid-voice-end" id="loid-voice-end" disabled>Encerrar</button></div>
        <p class="loid-voice-footnote">O navegador solicitará acesso ao microfone. O áudio é transmitido à API Gemini para gerar a conversa e não é salvo automaticamente no histórico de texto.</p>
      </div>`;
    document.body.append(overlay);
    overlay.querySelector("#loid-voice-close").addEventListener("click", closeVoiceModal);
    overlay.querySelector("#loid-voice-end").addEventListener("click", stopVoice);
    overlay.querySelector("#loid-voice-start").addEventListener("click", startVoice);
    overlay.addEventListener("click", (event) => { if (event.target === overlay) closeVoiceModal(); });
  }

  function setVoiceStatus(text, state = "idle") {
    const status = document.querySelector("#loid-voice-status");
    const orb = document.querySelector("#loid-voice-orb");
    if (status) status.textContent = text;
    if (orb) orb.dataset.state = state;
  }

  function addVoiceLine(role, text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const transcript = document.querySelector("#loid-voice-transcript");
    if (!transcript) return;
    const empty = transcript.querySelector(".loid-voice-empty");
    if (empty) empty.remove();
    let line = activeVoiceLines[role];
    if (!line || !line.isConnected) {
      line = el("div", `loid-voice-line ${role === "user" ? "loid-voice-user" : "loid-voice-assistant"}`);
      line.append(el("span", "loid-voice-line-label", role === "user" ? "VOCÊ" : "LOID"));
      line.append(el("p", "", clean));
      transcript.append(line);
      activeVoiceLines[role] = line;
    } else {
      const paragraph = line.querySelector("p");
      if (paragraph) paragraph.textContent = clean;
    }
    transcript.scrollTop = transcript.scrollHeight;
    voiceLines.push(`${role === "user" ? "Você" : "LOID"}: ${clean}`);
    if (voiceLines.length > 80) voiceLines = voiceLines.slice(-80);
  }

  function downsample(input, sourceRate, targetRate) {
    if (sourceRate === targetRate) return input;
    const ratio = sourceRate / targetRate;
    const output = new Float32Array(Math.floor(input.length / ratio));
    for (let i = 0; i < output.length; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(Math.floor((i + 1) * ratio), input.length);
      let sum = 0;
      for (let j = start; j < end; j++) sum += input[j];
      output[i] = sum / Math.max(1, end - start);
    }
    return output;
  }

  function pcmBase64(floatData) {
    const pcm = new Int16Array(floatData.length);
    for (let i = 0; i < floatData.length; i++) {
      const value = Math.max(-1, Math.min(1, floatData[i]));
      pcm[i] = value < 0 ? value * 32768 : value * 32767;
    }
    const bytes = new Uint8Array(pcm.buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function playPcmChunk(base64, mimeType) {
    if (!audioContext) return;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const samples = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const float = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) float[i] = samples[i] / 32768;
    const rateMatch = /rate=(\d+)/i.exec(mimeType || "");
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const buffer = audioContext.createBuffer(1, float.length, sampleRate);
    buffer.copyToChannel(float, 0);
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    const startAt = Math.max(audioContext.currentTime + 0.025, playbackCursor);
    source.start(startAt);
    playbackCursor = startAt + buffer.duration;
    setVoiceStatus("LOID está falando", "speaking");
    source.onended = () => {
      if (audioContext && audioContext.currentTime >= playbackCursor - 0.06) setVoiceStatus("Pode falar", "listening");
    };
  }

  async function startMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador não oferece acesso ao microfone nesta página.");
    voiceStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContextClass({ sampleRate: 16000 });
    await audioContext.resume();
    audioSource = audioContext.createMediaStreamSource(voiceStream);
    processor = audioContext.createScriptProcessor(4096, 1, 1);
    muteGain = audioContext.createGain();
    muteGain.gain.value = 0;
    processor.onaudioprocess = (event) => {
      if (!voiceReady || !voiceSocket || voiceSocket.readyState !== WebSocket.OPEN) return;
      const mono = event.inputBuffer.getChannelData(0);
      const resampled = downsample(mono, audioContext.sampleRate, 16000);
      const data = pcmBase64(resampled);
      voiceSocket.send(JSON.stringify({ realtimeInput: { audio: { data, mimeType: "audio/pcm;rate=16000" } } }));
    };
    audioSource.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(audioContext.destination);
    setVoiceStatus("Estou ouvindo você", "listening");
  }

  function voiceSystemInstruction() {
    const name = profileName();
    const context = Array.from(document.querySelectorAll('[data-testid="message-list"] article'))
      .map((article) => article.innerText || "")
      .join("\n")
      .slice(-5000);
    return `Você é LOID AI, um assistente virtual criado por Iago. ${name ? `O usuário prefere ser chamado de ${name}.` : "O visitante ainda não informou seu nome; não presuma que seja Iago."} Converse em português brasileiro, com naturalidade, clareza e objetividade. Fale como um assistente confiável, sem fingir ser humano. Use frases naturais para voz, evite listas longas quando estiver falando. O contexto recente do chat é apenas referência para continuar a conversa:\n${context}`;
  }

  function scheduleVoiceResume() {
    if (voiceManualClose || !voiceSessionToken || !voiceResumeHandle || voiceReconnectTimer || voiceResumeAttempts >= 4) return;
    voiceReady = false;
    setVoiceStatus("Reconectando a conversa…", "connecting");
    const oldSocket = voiceSocket;
    voiceSocket = null;
    if (oldSocket && oldSocket.readyState < WebSocket.CLOSING) {
      try { oldSocket.close(1000, "Retomando sessão Live"); } catch {}
    }
    voiceReconnectTimer = setTimeout(() => {
      voiceReconnectTimer = null;
      if (voiceManualClose || !voiceSessionToken || !voiceResumeHandle) return;
      voiceResumeAttempts += 1;
      connectLiveSocket(voiceSessionToken, voiceResumeHandle);
    }, 500);
  }

  function connectLiveSocket(token, resumeHandle = null) {
    const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(url);
    voiceSocket = socket;
    socket.onopen = () => {
      const sessionResumption = resumeHandle ? { handle: resumeHandle } : {};
      socket.send(JSON.stringify({ setup: {
        model: "models/gemini-4-live",
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        sessionResumption,
        contextWindowCompression: { slidingWindow: {} },
        systemInstruction: { parts: [{ text: voiceSystemInstruction() }] }
      } }));
    };
    socket.onmessage = async (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      const resumeUpdate = message.sessionResumptionUpdate;
      if (resumeUpdate?.resumable && resumeUpdate.newHandle) voiceResumeHandle = resumeUpdate.newHandle;
      if (message.goAway) {
        setVoiceStatus("Atualizando conexão de voz…", "connecting");
        scheduleVoiceResume();
        return;
      }
      if (message.setupComplete) {
        voiceReady = true;
        voiceResumeAttempts = 0;
        const endButton = document.querySelector("#loid-voice-end");
        const startButton = document.querySelector("#loid-voice-start");
        if (endButton) endButton.disabled = false;
        if (startButton) startButton.textContent = "Conversa ativa";
        if (!voiceStream) {
          await startMicrophone().catch((error) => {
            stopVoice();
            setVoiceStatus(error?.message || "Não foi possível acessar o microfone.", "error");
          });
        } else {
          setVoiceStatus("Pode falar", "listening");
        }
        return;
      }
      if (message.error) {
        setVoiceStatus(message.error.message || "Erro na conexão de voz", "error");
        return;
      }
      const content = message.serverContent;
      if (!content) return;
      if (content.inputTranscription?.text) addVoiceLine("user", content.inputTranscription.text);
      if (content.outputTranscription?.text) {
        activeVoiceLines.user = null;
        addVoiceLine("assistant", content.outputTranscription.text);
      }
      for (const part of content.modelTurn?.parts || []) {
        const audio = part.inlineData || part.inline_data;
        if (audio?.data) playPcmChunk(audio.data, audio.mimeType || audio.mime_type || "audio/pcm;rate=24000");
      }
      if (content.interrupted) {
        playbackCursor = audioContext?.currentTime || 0;
        setVoiceStatus("Pode falar", "listening");
      }
      if (content.turnComplete) {
        activeVoiceLines = { user: null, assistant: null };
        setVoiceStatus("Pode falar", "listening");
      }
    };
    socket.onerror = () => setVoiceStatus("Falha na conexão. Verifique a API Key e tente novamente.", "error");
    socket.onclose = () => {
      if (voiceSocket === socket) voiceSocket = null;
      voiceReady = false;
      if (!voiceManualClose && voiceSessionToken && voiceResumeHandle && !voiceReconnectTimer) {
        scheduleVoiceResume();
      } else if (!voiceManualClose && !voiceReconnectTimer) {
        setVoiceStatus("Conversa encerrada. Toque para tentar novamente.", "error");
        const startButton = document.querySelector("#loid-voice-start");
        const endButton = document.querySelector("#loid-voice-end");
        if (startButton) { startButton.disabled = false; startButton.textContent = "Tentar novamente"; }
        if (endButton) endButton.disabled = true;
      }
    };
  }

  async function startVoice() {
    if (voiceConnecting || voiceSocket) return;
    voiceConnecting = true;
    voiceManualClose = false;
    voiceResumeHandle = null;
    voiceResumeAttempts = 0;
    const startButton = document.querySelector("#loid-voice-start");
    const endButton = document.querySelector("#loid-voice-end");
    if (startButton) { startButton.disabled = true; startButton.textContent = "Conectando…"; }
    if (endButton) endButton.disabled = true;
    setVoiceStatus("Preparando conexão segura", "connecting");
    try {
      const key = selectedKey();
      const response = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: key?.provider === "gemini" ? key.apiKey : null, profileName: profileName(), context: voiceSystemInstruction() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token) throw new Error(data.error || "Não foi possível criar a sessão de voz. Confira a API Key Gemini.");
      voiceSessionToken = data.token;
      connectLiveSocket(voiceSessionToken);
    } catch (error) {
      stopVoice();
      setVoiceStatus(error?.message || "Não foi possível iniciar a voz", "error");
    } finally {
      voiceConnecting = false;
      if (startButton && !voiceSocket) { startButton.disabled = false; startButton.textContent = "Tentar novamente"; }
    }
  }

  function stopVoice() {
    voiceManualClose = true;
    voiceReady = false;
    voiceConnecting = false;
    if (voiceReconnectTimer) { clearTimeout(voiceReconnectTimer); voiceReconnectTimer = null; }
    voiceSessionToken = null;
    voiceResumeHandle = null;
    voiceResumeAttempts = 0;
    if (processor) { processor.disconnect(); processor.onaudioprocess = null; processor = null; }
    if (audioSource) { audioSource.disconnect(); audioSource = null; }
    if (muteGain) { muteGain.disconnect(); muteGain = null; }
    if (voiceStream) { voiceStream.getTracks().forEach((track) => track.stop()); voiceStream = null; }
    if (voiceSocket) {
      const socket = voiceSocket;
      voiceSocket = null;
      try { socket.close(1000, "Sessão encerrada pelo usuário"); } catch {}
    }
    if (audioContext) { const ctx = audioContext; audioContext = null; ctx.close().catch(() => {}); }
    playbackCursor = 0;
    const startButton = document.querySelector("#loid-voice-start");
    const endButton = document.querySelector("#loid-voice-end");
    if (startButton) { startButton.disabled = false; startButton.textContent = "Iniciar conversa"; }
    if (endButton) endButton.disabled = true;
    setVoiceStatus("Pronto para conversar", "idle");
  }

  function openVoiceModal() {
    createVoiceModal();
    const overlay = document.querySelector("#loid-voice-layer");
    overlay?.classList.add("is-open");
    voiceLines = [];
    activeVoiceLines = { user: null, assistant: null };
    const transcript = document.querySelector("#loid-voice-transcript");
    if (transcript) { transcript.replaceChildren(el("p", "loid-voice-empty", "A transcrição aparece aqui durante a conversa.")); }
  }
  function closeVoiceModal() {
    stopVoice();
    document.querySelector("#loid-voice-layer")?.classList.remove("is-open");
  }

  function renderVoiceButton() {
    const imageButton = document.querySelector('button[aria-label="Anexar imagem"]');
    const toolbar = imageButton?.parentElement;
    if (!toolbar || toolbar.querySelector("#loid-voice-open")) return;
    const button = el("button", "loid-voice-open-button", "Voz");
    button.id = "loid-voice-open";
    button.type = "button";
    button.setAttribute("aria-label", "Conversar por voz com o LOID");
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"></rect><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"></path></svg><span>Voz</span>`;
    button.addEventListener("click", openVoiceModal);
    toolbar.append(button);
  }

  function replaceBrandMarks() {
    document.querySelectorAll('svg[viewBox="0 0 40 40"]').forEach((svg) => {
      if (svg.dataset.loidBrandReplaced === "1") return;
      const image = document.createElement("img");
      image.src = "/assets/loid-emblem.svg";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      image.className = svg.getAttribute("class") || "";
      image.style.width = `${Number(svg.getAttribute("width") || 32)}px`;
      image.style.height = `${Number(svg.getAttribute("height") || 32)}px`;
      image.style.objectFit = "contain";
      image.dataset.loidBrandMark = "1";
      svg.replaceWith(image);
    });
  }

  function annotateMessages() {
    document.querySelectorAll('[data-testid="message-list"] article').forEach((article) => {
      const spans = Array.from(article.querySelectorAll("span"));
      const isUser = spans.some((span) => span.textContent.trim() === "Você");
      const isAssistant = spans.some((span) => span.textContent.trim() === "LOID AI");
      if (isUser) article.classList.add("loid-user-message");
      if (isAssistant) article.classList.add("loid-assistant-message");
    });
  }

  function boot() {
    installFetchBridge();
    createVoiceModal();
    renderApiManager();
    renderComposerSelector();
    renderVoiceButton();
    replaceBrandMarks();
    annotateMessages();
    let refreshQueued = false;
    const observer = new MutationObserver(() => {
      if (refreshQueued) return;
      refreshQueued = true;
      requestAnimationFrame(() => {
        refreshQueued = false;
        renderApiManager();
        renderComposerSelector();
        renderVoiceButton();
        replaceBrandMarks();
        annotateMessages();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
  window.addEventListener("pagehide", stopVoice);
})();
