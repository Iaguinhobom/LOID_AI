import { Keyboard, Mic, MicOff, PhoneOff, RefreshCw, Send, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, LoidModeId } from '../types/chat';
import { blobToBase64Data, calculateRmsLevel } from '../utils/voiceAudio';
import { LoidLogo } from './LoidLogo';
import { VoiceOrb } from './VoiceOrb';

interface VoiceModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  selectedModel: string;
  selectedMode: LoidModeId;
  onAppendVoiceExchange: (userText: string, assistantText: string) => void;
}

type VoicePhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'denied' | 'error';

const SILENCE_MS = 1200; // pausa que encerra a sua fala
const MIN_SPEECH_MS = 250; // ignora estalos curtos
const MAX_TURN_MS = 30000;
const IDLE_RESET_MS = 8000; // descarta gravação só com silêncio

export function VoiceModeModal(props: VoiceModeModalProps) {
  const { isOpen, onClose, settings, selectedModel } = props;
  const [phase, setPhaseState] = useState<VoicePhase>('connecting');
  const [errorMessage, setErrorMessage] = useState('');
  const [userCaption, setUserCaption] = useState('');
  const [assistantCaption, setAssistantCaption] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [text, setText] = useState('');
  const [lastAudioSrc, setLastAudioSrc] = useState<string | null>(null);

  const propsRef = useRef(props);
  propsRef.current = props;
  const phaseRef = useRef<VoicePhase>('connecting');
  const levelRef = useRef(0);
  const mutedRef = useRef(false);
  const aliveRef = useRef(false);
  const turnRef = useRef(0); // invalida respostas e áudios antigos
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const vadRef = useRef({ start: 0, speech: 0, lastVoice: 0, floor: 0.03 });

  const setPhase = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const stopPlayback = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const discardRecording = useCallback(() => {
    const rec = recorderRef.current;
    recorderRef.current = null;
    setHearing(false);
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      rec.stop();
    }
  }, []);

  // Volta a ouvir (ou ao estado de repouso possível).
  const listen = useCallback(() => {
    if (!aliveRef.current) return;
    discardRecording();
    const stream = streamRef.current;
    if (!stream) return setPhase('denied');
    if (mutedRef.current) return setPhase('muted');

    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) =>
      MediaRecorder.isTypeSupported(t)
    );
    try {
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      recorderRef.current = rec;
      rec.start();
    } catch {
      setErrorMessage('Não foi possível gravar neste navegador. Use o teclado.');
      return setPhase('error');
    }
    vadRef.current = { ...vadRef.current, start: performance.now(), speech: 0, lastVoice: 0 };
    setPhase('listening');
  }, [discardRecording, setPhase]);

  const speakWithBrowser = useCallback(
    (reply: string, turn: number) => {
      if (turn !== turnRef.current) return;
      if (!('speechSynthesis' in window)) return listen();
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(reply);
      utter.lang = 'pt-BR';
      utter.rate = 1.02;
      utter.pitch = 0.92;
      const pt = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'));
      const voice =
        pt.find((v) => /(antonio|daniel|felipe|rafael|luciano|tiago|rodrigo|fabio|donato|male|masculin)/i.test(v.name)) ??
        pt[0];
      if (voice) utter.voice = voice;
      utter.onend = utter.onerror = () => {
        if (turn === turnRef.current) listen();
      };
      setPhase('speaking');
      window.speechSynthesis.speak(utter);
    },
    [listen, setPhase]
  );

  const play = useCallback(
    async (src: string, reply: string) => {
      stopPlayback();
      discardRecording();
      const turn = ++turnRef.current;
      const audio = new Audio(src);
      audioRef.current = audio;
      setPhase('speaking');
      let fellBack = false;
      const fallback = () => {
        if (fellBack || turn !== turnRef.current) return;
        fellBack = true;
        speakWithBrowser(reply, turn);
      };
      audio.onended = () => {
        if (turn === turnRef.current) listen();
      };
      audio.onerror = fallback;
      try {
        await audio.play();
      } catch {
        fallback();
      }
    },
    [discardRecording, listen, setPhase, speakWithBrowser, stopPlayback]
  );

  const sendTurn = useCallback(
    async (payload: { audioBase64?: string; mimeType?: string; text?: string }) => {
      stopPlayback();
      discardRecording();
      const turn = ++turnRef.current;
      abortRef.current?.abort();
      const abort = new AbortController();
      abortRef.current = abort;
      setPhase('thinking');
      setErrorMessage('');
      setLastAudioSrc(null);
      const p = propsRef.current;
      try {
        const res = await fetch('/api/voice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abort.signal,
          body: JSON.stringify({
            ...payload,
            model: p.selectedModel,
            mode: p.selectedMode,
            preset: p.settings.preset,
            customInstruction: p.settings.customInstruction,
            userName: p.settings.userName,
            voiceName: p.settings.voiceName,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          transcript?: string;
          reply?: string;
          audioBase64?: string | null;
          audioMimeType?: string | null;
          audioUrl?: string | null;
          error?: string;
        };
        if (turn !== turnRef.current) return;
        if (!res.ok) throw new Error(data.error || `Falha no modo de voz (HTTP ${res.status}).`);

        const said = (data.transcript || payload.text || '').trim();
        const reply = (data.reply || '').trim();
        setUserCaption(said);
        setAssistantCaption(reply);
        if (said && reply) propsRef.current.onAppendVoiceExchange(said, reply);

        const src = data.audioBase64
          ? `data:${data.audioMimeType || 'audio/wav'};base64,${data.audioBase64}`
          : data.audioUrl || null;
        if (src) {
          setLastAudioSrc(src);
          await play(src, reply);
        } else if (reply) {
          speakWithBrowser(reply, turn);
        } else {
          listen();
        }
      } catch (err) {
        if (turn !== turnRef.current) return;
        setErrorMessage(err instanceof Error ? err.message : 'Erro inesperado no modo de voz.');
        setPhase('error');
      }
    },
    [discardRecording, listen, play, setPhase, speakWithBrowser, stopPlayback]
  );

  const finishRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    recorderRef.current = null;
    setHearing(false);
    setPhase('thinking');
    const chunks: Blob[] = [];
    const turn = turnRef.current;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = async () => {
      if (!aliveRef.current || turn !== turnRef.current) return;
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (blob.size < 350) return listen();
      const audioBase64 = await blobToBase64Data(blob);
      if (turn === turnRef.current) await sendTurn({ audioBase64, mimeType: blob.type });
    };
    rec.stop();
  }, [listen, sendTurn, setPhase]);

  // Detecção de voz: roda a cada 50 ms enquanto a sessão está aberta.
  const monitor = useCallback(
    (analyser: AnalyserNode, buf: Float32Array<ArrayBuffer>) => {
      analyser.getFloatTimeDomainData(buf);
      const level = mutedRef.current ? 0 : calculateRmsLevel(buf);
      levelRef.current = level;
      if (phaseRef.current !== 'listening') return;

      const v = vadRef.current;
      const now = performance.now();
      const talking = level > Math.max(0.07, v.floor * 2.5);
      if (talking) {
        v.speech += 50;
        v.lastVoice = now;
      } else {
        v.floor = v.floor * 0.95 + level * 0.05;
      }
      const heard = v.speech >= MIN_SPEECH_MS;
      setHearing(heard);
      if (heard && (now - v.lastVoice > SILENCE_MS || now - v.start > MAX_TURN_MS)) finishRecording();
      else if (!heard && now - v.start > IDLE_RESET_MS) listen();
    },
    [finishRecording, listen]
  );

  const cleanup = useCallback(() => {
    aliveRef.current = false;
    turnRef.current++;
    abortRef.current?.abort();
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    discardRecording();
    stopPlayback();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }, [discardRecording, stopPlayback]);

  const start = useCallback(async () => {
    cleanup();
    aliveRef.current = true;
    const session = turnRef.current;
    mutedRef.current = false;
    setIsMuted(false);
    setPhase('connecting');
    setErrorMessage('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!aliveRef.current || session !== turnRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      ctx.resume().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      timerRef.current = window.setInterval(() => monitor(analyser, buf), 50);
      listen();
    } catch (err) {
      if (!aliveRef.current || session !== turnRef.current) return;
      setPhase('denied');
      setShowKeyboard(true);
      setErrorMessage(
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Permissão de microfone negada. Libere no navegador ou digite abaixo.'
          : 'Não foi possível abrir o microfone. Digite abaixo ou tente novamente.'
      );
    }
  }, [cleanup, listen, monitor, setPhase]);

  const toggleMute = useCallback(
    (next: boolean) => {
      mutedRef.current = next;
      setIsMuted(next);
      streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
      const current = phaseRef.current;
      if (next && current === 'listening') {
        discardRecording();
        setPhase('muted');
      } else if (!next && current === 'muted') {
        listen();
      }
    },
    [discardRecording, listen, setPhase]
  );

  useEffect(() => {
    if (!isOpen) return;
    setUserCaption('');
    setAssistantCaption('');
    setLastAudioSrc(null);
    start();
    // Microfone não fica aberto com o app em segundo plano.
    const onHide = () => {
      if (document.hidden) toggleMute(true);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      cleanup();
    };
  }, [isOpen, start, cleanup, toggleMute]);

  if (!isOpen) return null;

  const tapOrb = () => {
    const current = phaseRef.current;
    if (current === 'speaking') {
      turnRef.current++;
      stopPlayback();
      listen();
    } else if (current === 'listening') finishRecording();
    else if (current === 'muted') toggleMute(false);
    else if (current === 'error') listen();
    else if (current === 'denied') start();
  };

  const title: Record<VoicePhase, string> = {
    connecting: 'Iniciando',
    listening: hearing ? 'Ouvindo você' : 'Pode falar',
    thinking: 'Processando',
    speaking: 'LOID falando',
    muted: 'Em pausa',
    denied: 'Sem microfone',
    error: 'Falha na conexão',
  };
  const hint: Record<VoicePhase, string> = {
    connecting: 'Preparando o microfone…',
    listening: hearing ? 'Faça uma pausa para enviar' : 'Conversa contínua, sem apertar botão',
    thinking: 'Transcrevendo e pensando…',
    speaking: 'Toque no núcleo para interromper',
    muted: 'Toque no núcleo para voltar',
    denied: 'Toque no núcleo para tentar de novo',
    error: 'Toque no núcleo para tentar de novo',
  };

  const glass = 'border border-white/10 bg-white/[0.04] backdrop-blur-xl';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-mode-title"
      className="loid-safe-bottom fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#05050A] px-4 py-4"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 90% 55% at 50% 38%, rgba(200,50,73,0.20), transparent 70%), radial-gradient(ellipse 70% 40% at 50% 105%, rgba(110,70,255,0.14), transparent 70%)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse at 50% 40%, #000, transparent 70%)',
        }}
      />

      <header className={`relative mx-auto flex w-full max-w-xl items-center gap-3 rounded-2xl px-3 py-2.5 ${glass}`}>
        <LoidLogo size={30} />
        <div className="min-w-0 flex-1">
          <h2 id="voice-mode-title" className="truncate text-sm font-bold tracking-[0.18em] text-white">
            LOID VOICE
          </h2>
          <p className="truncate font-mono text-[10px] text-[#9693A0]">
            {selectedModel} · {settings.voiceName}
          </p>
        </div>
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            isMuted || phase === 'denied' || phase === 'error'
              ? 'bg-[#6B6875]'
              : 'animate-pulse bg-[#FF4D68] shadow-[0_0_10px_#FF4D68]'
          }`}
        />
      </header>

      <main className="relative mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-center justify-center text-center">
        <button
          type="button"
          onClick={tapOrb}
          aria-label={hint[phase]}
          className="relative aspect-square w-full max-w-[min(100%,21rem,46dvh)] shrink rounded-full focus-visible:outline-2 focus-visible:outline-[#C83249]"
        >
          <VoiceOrb phaseRef={phaseRef} levelRef={levelRef} />
        </button>

        <p aria-live="polite" className="text-2xl font-semibold tracking-tight text-white">
          {title[phase]}
        </p>
        <p className="mt-1 text-xs text-[#9693A0]">{hint[phase]}</p>

        {errorMessage && (
          <p className="mt-3 w-full rounded-2xl border border-[#C83249]/40 bg-[#C83249]/10 px-4 py-2.5 text-xs text-[#F3F2F4]">
            {errorMessage}
          </p>
        )}

        {(userCaption || assistantCaption) && (
          <div className={`mt-4 max-h-[20dvh] w-full overflow-y-auto rounded-2xl p-4 text-left ${glass}`}>
            {userCaption && <p className="text-xs text-[#9693A0]">{userCaption}</p>}
            {assistantCaption && <p className="mt-1.5 text-sm leading-relaxed text-white">{assistantCaption}</p>}
            {lastAudioSrc && phase !== 'speaking' && phase !== 'thinking' && (
              <button
                type="button"
                onClick={() => play(lastAudioSrc, assistantCaption)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#FF7A90]"
              >
                <Volume2 className="h-3.5 w-3.5" /> Ouvir novamente
              </button>
            )}
          </div>
        )}
      </main>

      {showKeyboard && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = text.trim();
            if (!value || phase === 'thinking') return;
            setText('');
            sendTurn({ text: value });
          }}
          className={`relative mx-auto mb-3 flex w-full max-w-xl items-center gap-2 rounded-2xl p-1.5 ${glass}`}
        >
          <input
            autoFocus
            aria-label="Mensagem para o LOID"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Digite para o LOID…"
            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim() || phase === 'thinking'}
            aria-label="Enviar"
            className="grid h-10 w-10 place-items-center rounded-xl bg-[#C83249] text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}

      <footer className="relative mx-auto flex items-center justify-center gap-6 pb-1">
        <button
          type="button"
          onClick={() => toggleMute(!isMuted)}
          disabled={phase === 'denied'}
          aria-label={isMuted ? 'Ativar microfone' : 'Silenciar'}
          aria-pressed={isMuted}
          className={`grid h-14 w-14 place-items-center rounded-full text-white disabled:opacity-40 ${glass}`}
        >
          {isMuted ? <MicOff className="h-5 w-5 text-[#FF4D68]" /> : <Mic className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={() => {
            cleanup();
            onClose();
          }}
          aria-label="Encerrar modo de voz"
          className="grid h-[68px] w-[68px] place-items-center rounded-full bg-gradient-to-br from-[#FF4D68] to-[#9E1B34] text-white shadow-[0_0_34px_rgba(255,77,104,0.45)]"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={() => (phase === 'denied' ? start() : setShowKeyboard((v) => !v))}
          aria-label={phase === 'denied' ? 'Tentar microfone' : 'Teclado'}
          className={`grid h-14 w-14 place-items-center rounded-full text-white ${glass}`}
        >
          {phase === 'denied' ? <RefreshCw className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
        </button>
      </footer>
    </div>
  );
}
