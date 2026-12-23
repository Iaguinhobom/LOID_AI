import { Mic, MicOff, PhoneOff, RefreshCw, Send, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, LoidModeId } from '../types/chat';
import { blobToBase64Data, calculateRmsLevel } from '../utils/voiceAudio';
import { LoidLogo } from './LoidLogo';

interface VoiceModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  selectedModel: string;
  selectedMode: LoidModeId;
  onAppendVoiceExchange: (userText: string, assistantText: string) => void;
}

type VoicePhase =
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'permission-denied'
  | 'error';

export function VoiceModeModal({
  isOpen,
  onClose,
  settings,
  selectedModel,
  selectedMode,
  onAppendVoiceExchange,
}: VoiceModeModalProps) {
  const [phase, setPhase] = useState<VoicePhase>('connecting');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [userCaption, setUserCaption] = useState<string>('');
  const [assistantCaption, setAssistantCaption] = useState<string>('');
  const [isMuted, setIsMuted] = useState(false);
  const [isRecordingTurn, setIsRecordingTurn] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [fallbackText, setFallbackText] = useState('');
  const [lastAudioSrc, setLastAudioSrc] = useState<string | null>(null);

  const isMutedRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const analyserRafRef = useRef<number | null>(null);
  const turnAudioElRef = useRef<HTMLAudioElement | null>(null);
  const closedByUserRef = useRef(false);

  const stopPlayback = useCallback(() => {
    if (turnAudioElRef.current) {
      turnAudioElRef.current.pause();
      turnAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const cleanupResources = useCallback(() => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    stopPlayback();

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
  }, [stopPlayback]);

  const speakWithBrowserFallback = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPhase(isMutedRef.current ? 'muted' : 'listening');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 1.02;
    utter.pitch = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
    const preferredMale = ptVoices.find((v) =>
      /(antonio|daniel|felipe|rafael|luciano|tiago|rodrigo|fabio|donato|male|masculin)/i.test(v.name)
    );
    const ptVoice = preferredMale ?? ptVoices[0];
    if (ptVoice) utter.voice = ptVoice;
    utter.onstart = () => setPhase('speaking');
    utter.onend = () => {
      if (!closedByUserRef.current) {
        setPhase(isMutedRef.current ? 'muted' : 'listening');
        setAudioLevel(0);
      }
    };
    utter.onerror = () => {
      if (!closedByUserRef.current) {
        setPhase(isMutedRef.current ? 'muted' : 'listening');
        setAudioLevel(0);
      }
    };
    setPhase('speaking');
    window.speechSynthesis.speak(utter);
  }, []);

  const playReturnedAudio = useCallback(
    async (src: string, replyText: string) => {
      stopPlayback();
      const audio = new Audio(src);
      turnAudioElRef.current = audio;
      setPhase('speaking');
      setAudioLevel(0.45);
      audio.onended = () => {
        if (!closedByUserRef.current) {
          setPhase(isMutedRef.current ? 'muted' : 'listening');
          setAudioLevel(0);
        }
      };
      audio.onerror = () => {
        speakWithBrowserFallback(replyText);
      };
      try {
        await audio.play();
      } catch {
        speakWithBrowserFallback(replyText);
      }
    },
    [speakWithBrowserFallback, stopPlayback]
  );

  const sendTurnPayload = useCallback(
    async (payload: { audioBase64?: string; mimeType?: string; text?: string }) => {
      setPhase('thinking');
      setErrorMessage('');
      setLastAudioSrc(null);
      try {
        const res = await fetch('/api/voice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            model: selectedModel,
            mode: selectedMode,
            preset: settings.preset,
            customInstruction: settings.customInstruction,
            userName: settings.userName,
            voiceName: settings.voiceName,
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

        if (!res.ok) {
          throw new Error(data.error || `Falha no modo de voz (HTTP ${res.status}).`);
        }

        const userSpoken = (data.transcript || payload.text || '').trim();
        const reply = (data.reply || '').trim();
        if (userSpoken) setUserCaption(userSpoken);
        if (reply) setAssistantCaption(reply);
        if (userSpoken && reply) {
          onAppendVoiceExchange(userSpoken, reply);
        }

        const audioSrc = data.audioBase64
          ? `data:${data.audioMimeType || 'audio/wav'};base64,${data.audioBase64}`
          : data.audioUrl || null;

        if (audioSrc) {
          setLastAudioSrc(audioSrc);
          await playReturnedAudio(audioSrc, reply);
        } else if (reply) {
          speakWithBrowserFallback(reply);
        } else {
          setPhase(isMutedRef.current ? 'muted' : 'listening');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro inesperado no modo de voz.';
        setErrorMessage(msg);
        setPhase('error');
      }
    },
    [
      onAppendVoiceExchange,
      playReturnedAudio,
      selectedMode,
      selectedModel,
      settings.customInstruction,
      settings.preset,
      settings.userName,
      settings.voiceName,
      speakWithBrowserFallback,
    ]
  );

  const startTurnListening = useCallback(async (stream: MediaStream) => {
    setPhase('listening');
    setStatusNotice('Voz LOID Neural ativa (Whisper STT + Chat + TTS sem chave).');
    try {
      const audioCtx = new AudioContext();
      inputCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const freqBuf = new Float32Array(analyser.fftSize);

      const monitor = () => {
        if (closedByUserRef.current) return;
        analyser.getFloatTimeDomainData(freqBuf);
        setAudioLevel(isMutedRef.current ? 0 : calculateRmsLevel(freqBuf));
        analyserRafRef.current = requestAnimationFrame(monitor);
      };
      analyserRafRef.current = requestAnimationFrame(monitor);
    } catch {
      // AudioContext visualizer optional
    }
  }, []);

  const startRecordingTurn = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || isRecordingTurn || phase === 'thinking') return;
    stopPlayback();

    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    recordedChunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      setIsRecordingTurn(false);
      const chunks = recordedChunksRef.current;
      recordedChunksRef.current = [];
      if (!chunks.length || closedByUserRef.current) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size < 350) return;
      const audioBase64 = await blobToBase64Data(blob);
      await sendTurnPayload({ audioBase64, mimeType: blob.type || 'audio/webm' });
    };

    mediaRecorderRef.current = recorder;
    recorder.start(200);
    setIsRecordingTurn(true);
    setPhase('listening');
  }, [isRecordingTurn, phase, sendTurnPayload, stopPlayback]);

  const stopRecordingAndSendTurn = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }, []);

  const initializeSession = useCallback(async () => {
    cleanupResources();
    closedByUserRef.current = false;
    setPhase('connecting');
    setErrorMessage('');
    setStatusNotice('');
    setUserCaption('');
    setAssistantCaption('');
    setLastAudioSrc(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPhase('permission-denied');
      setErrorMessage(
        'Navegador sem acesso ao microfone aqui. Você pode digitar abaixo para o LOID responder falando.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      await startTurnListening(stream);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setPhase('permission-denied');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          'Permissão de microfone negada. Libere o microfone no navegador ou digite abaixo para conversar com áudio.'
        );
      } else if (name === 'NotFoundError') {
        setErrorMessage(
          'Nenhum microfone encontrado neste aparelho. Você pode enviar texto abaixo para ouvir a resposta.'
        );
      } else {
        setErrorMessage(
          'Não foi possível abrir o microfone agora. Use o campo de texto abaixo ou tente novamente.'
        );
      }
    }
  }, [cleanupResources, startTurnListening]);

  useEffect(() => {
    if (!isOpen) return;
    initializeSession();
    return () => {
      closedByUserRef.current = true;
      cleanupResources();
    };
  }, [isOpen, initializeSession, cleanupResources]);

  if (!isOpen) return null;

  const toggleMute = () => {
    const next = !isMuted;
    isMutedRef.current = next;
    setIsMuted(next);
    if (streamRef.current) {
      for (const track of streamRef.current.getAudioTracks()) {
        track.enabled = !next;
      }
    }
    if (next) {
      setPhase('muted');
      setAudioLevel(0);
    } else if (phase === 'muted') {
      setPhase('listening');
    }
  };

  const phaseLabel: Record<VoicePhase, string> = {
    connecting: 'Preparando microfone e voz…',
    listening: isRecordingTurn ? 'Gravando sua fala… toque para enviar' : 'Pronto para ouvir você',
    thinking: 'Transcrevendo e pensando…',
    speaking: 'LOID está falando…',
    muted: 'Microfone silenciado',
    'permission-denied': 'Microfone indisponível',
    error: 'Erro ao processar fala',
  };

  const ringScale = 1 + Math.min(0.32, audioLevel * 0.32);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-mode-title"
      className="loid-safe-bottom fixed inset-0 z-50 flex flex-col justify-between bg-[#08080C]/98 px-4 py-5 backdrop-blur-md sm:px-8 sm:py-6"
    >
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <LoidLogo size={28} />
          <div className="min-w-0">
            <h2 id="voice-mode-title" className="truncate text-sm font-bold text-[#F3F2F4]">
              Modo de Voz do LOID
            </h2>
            <p className="truncate text-xs text-[#9693A0]">
              Whisper + {selectedModel} · Voz {settings.voiceName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            closedByUserRef.current = true;
            cleanupResources();
            onClose();
          }}
          aria-label="Encerrar modo de voz"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#101017] px-3.5 text-xs font-semibold text-[#F3F2F4] transition-colors hover:bg-[#191923] whitespace-nowrap"
        >
          <PhoneOff className="h-4 w-4 text-[#E05267]" />
          <span>Encerrar</span>
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-5 text-center">
        <div className="relative flex h-44 w-44 items-center justify-center sm:h-48 sm:w-48">
          <div
            aria-hidden="true"
            style={{
              transform: `scale(${ringScale})`,
              opacity: phase === 'speaking' || isRecordingTurn ? 0.58 : 0.2,
            }}
            className={`absolute inset-2 rounded-full transition-transform duration-100 ${
              phase === 'speaking' || isRecordingTurn
                ? 'bg-[#C83249]/25 ring-2 ring-[#C83249]/65'
                : 'bg-white/[0.06] ring-1 ring-white/20'
            }`}
          />
          <div className="relative grid h-32 w-32 place-items-center rounded-full border border-white/[0.12] bg-[#101017] shadow-2xl">
            <LoidLogo size={72} />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#F3F2F4]">
          {phase === 'speaking' && <Volume2 className="h-4 w-4 text-[#E05267]" />}
          <span>{phaseLabel[phase]}</span>
        </div>

        {statusNotice && (
          <p className="mt-1.5 max-w-md text-xs text-[#9693A0]">{statusNotice}</p>
        )}

        {errorMessage && (
          <div className="mt-4 w-full rounded-xl border border-[#C83249]/40 bg-[#191116] px-4 py-3 text-xs leading-relaxed text-[#F3F2F4]">
            <p>{errorMessage}</p>
            <p className="mt-1.5 text-[11px] text-[#9693A0]">
              A saída de voz (TTS) continua disponível enviando uma mensagem no campo de texto abaixo.
            </p>
          </div>
        )}

        {(userCaption || assistantCaption) && (
          <div className="mt-5 w-full space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#101017] p-4 text-left">
            {userCaption && (
              <p className="text-xs leading-relaxed text-[#D8D8E0]">
                <span className="font-semibold text-[#F3F2F4]">Você:</span> {userCaption}
              </p>
            )}
            {assistantCaption && (
              <div className="space-y-2">
                <p className="text-sm leading-relaxed text-[#F3F2F4]">
                  <span className="font-semibold text-[#E05267]">LOID:</span> {assistantCaption}
                </p>
                {lastAudioSrc && (
                  <button
                    type="button"
                    onClick={() => playReturnedAudio(lastAudioSrc, assistantCaption)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#191923] px-3 text-xs font-medium text-[#F3F2F4] hover:bg-white/[0.1]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#E05267]" />
                    <span>Ouvir novamente</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const text = fallbackText.trim();
            if (!text || phase === 'thinking') return;
            setFallbackText('');
            await sendTurnPayload({ text });
          }}
          className="mt-4 flex w-full items-center gap-2"
        >
          <label htmlFor="voice-fallback-input" className="sr-only">
            Enviar fala por texto
          </label>
          <input
            id="voice-fallback-input"
            type="text"
            value={fallbackText}
            onChange={(e) => setFallbackText(e.target.value)}
            placeholder="Ou digite uma frase para o LOID responder falando…"
            className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#101017] px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!fallbackText.trim() || phase === 'thinking'}
            aria-label="Enviar fala em texto"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#C83249] text-white hover:bg-[#D84158] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-center gap-3">
        {phase !== 'permission-denied' && (
          <button
            type="button"
            onClick={toggleMute}
            className={`inline-flex h-12 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
              isMuted
                ? 'border-[#C83249]/55 bg-[#C83249]/18 text-[#F3F2F4]'
                : 'border-white/[0.1] bg-[#101017] text-[#F3F2F4] hover:bg-[#191923]'
            }`}
          >
            {isMuted ? <MicOff className="h-4 w-4 text-[#E05267]" /> : <Mic className="h-4 w-4 text-[#E05267]" />}
            <span>{isMuted ? 'Ativar microfone' : 'Silenciar'}</span>
          </button>
        )}

        {phase !== 'permission-denied' && (
          <button
            type="button"
            disabled={isMuted || phase === 'thinking'}
            onClick={() => {
              if (isRecordingTurn) {
                stopRecordingAndSendTurn();
              } else {
                startRecordingTurn();
              }
            }}
            className={`inline-flex h-12 shrink-0 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-45 ${
              isRecordingTurn
                ? 'bg-[#B0243A] hover:bg-[#C83249]'
                : 'bg-[#C83249] hover:bg-[#D84158]'
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>{isRecordingTurn ? 'Enviar fala agora' : 'Gravar fala'}</span>
          </button>
        )}

        {(phase === 'permission-denied' || phase === 'error') && (
          <button
            type="button"
            onClick={() => initializeSession()}
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl border border-white/[0.12] bg-[#101017] px-4 text-sm font-semibold text-[#F3F2F4] hover:bg-[#191923] whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4 text-[#E05267]" />
            <span>Tentar microfone novamente</span>
          </button>
        )}
      </div>
    </div>
  );
}
