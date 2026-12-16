import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  createGuestAuthSession,
  createPhoneAuthSession,
  formatPhoneDisplay,
  type LoidAuthSession,
} from '../utils/authSession';
import {
  signInWithEmailPasswordAuth,
  signInWithGoogleAccount,
} from '../utils/firebaseAuth';
import { LoidLogo } from './LoidLogo';

interface AuthGateModalProps {
  isOpen: boolean;
  canDismiss?: boolean;
  currentSession?: LoidAuthSession | null;
  defaultName?: string;
  onClose?: () => void;
  onAuthenticated: (session: LoidAuthSession) => void;
}

type AuthTab = 'email' | 'phone' | 'guest';

function GoogleColorIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12Z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.4Z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-3.8 0-5.2-2.6-5.4-3.8l-3.2 2.5c1.5 3 4.6 5 8.6 5Z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.1 3.1l2.9 2.4c1.7-1.6 2.9-4 2.9-7.8Z"
      />
    </svg>
  );
}

export function AuthGateModal({
  isOpen,
  canDismiss = false,
  currentSession,
  defaultName = '',
  onClose,
  onAuthenticated,
}: AuthGateModalProps) {
  const initialTab: AuthTab =
    currentSession?.method === 'phone'
      ? 'phone'
      : currentSession?.method === 'guest'
        ? 'guest'
        : 'email';

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState(
    currentSession?.displayName && currentSession.method !== 'guest'
      ? currentSession.displayName
      : defaultName
  );
  const [email, setEmail] = useState(
    currentSession?.method === 'email' || currentSession?.method === 'google'
      ? currentSession.identifier
      : ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState(
    currentSession?.method === 'phone' ? currentSession.identifier : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEmailMode('login');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    if (submitting || googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogleAccount();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || googleLoading) return;
    setError(null);

    if (tab === 'email') {
      setSubmitting(true);
      try {
        const res = await signInWithEmailPasswordAuth({
          mode: emailMode,
          email,
          password,
          confirmPassword: emailMode === 'register' ? confirmPassword : undefined,
          name: emailMode === 'register' ? name : undefined,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setPassword('');
        setConfirmPassword('');
        onAuthenticated(res.session);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (tab === 'phone') {
      const res = createPhoneAuthSession(phone, name);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
      return;
    }

    onAuthenticated(createGuestAuthSession(name || defaultName));
  };

  const handleGuestInstant = () => {
    if (submitting || googleLoading) return;
    setError(null);
    onAuthenticated(createGuestAuthSession(name || defaultName));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="loid-auth-title"
      onClick={(e) => {
        if (canDismiss && e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#06060A]/85 p-3.5 backdrop-blur-xl sm:p-6"
    >
      <div className="loid-glass-elevated loid-animate-in relative w-full max-w-md overflow-hidden rounded-3xl p-5 sm:p-6">
        {canDismiss && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de login"
            className="loid-liquid-btn absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-xl text-[#D8D8E0] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="flex flex-col items-center text-center">
          <div className="loid-glass grid h-15 w-15 place-items-center rounded-2xl border-[#C83249]/35">
            <LoidLogo size={42} />
          </div>
          <h2 id="loid-auth-title" className="mt-3 text-xl font-bold tracking-tight text-[#F3F2F4]">
            Acessar o <span className="text-[#E05267]">LOID AI</span>
          </h2>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#9693A0]">
            Entre escolhendo sua conta Google, faça login com E-mail e Senha ou acesse como Convidado.
          </p>
        </div>

        {/* Google One-Tap Account Chooser */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || submitting}
          className="loid-liquid-btn mt-4 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl border-white/25 px-4 text-sm font-semibold text-[#F3F2F4] hover:text-white disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin text-[#E05267]" />
          ) : (
            <GoogleColorIcon />
          )}
          <span>{googleLoading ? 'Conectando com Google…' : 'Entrar com Google'}</span>
        </button>

        <div className="my-3.5 flex items-center gap-3 text-[11px] text-[#9693A0]">
          <span className="h-px flex-1 bg-white/[0.1]" />
          <span>ou acesse com</span>
          <span className="h-px flex-1 bg-white/[0.1]" />
        </div>

        {/* Liquid Glass Method Selector */}
        <div
          role="tablist"
          aria-label="Forma de acesso"
          className="loid-glass grid grid-cols-3 gap-1 rounded-2xl p-1"
        >
          {(
            [
              { id: 'email', label: 'E-mail', icon: Mail },
              { id: 'phone', label: 'Telefone', icon: Phone },
              { id: 'guest', label: 'Convidado', icon: UserCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`flex min-h-[40px] min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-2 sm:text-xs ${
                  active
                    ? 'loid-liquid-accent text-white'
                    : 'text-[#9693A0] hover:bg-white/[0.05] hover:text-[#F3F2F4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-3.5 space-y-3">
          {tab === 'email' && (
            <>
              <div className="loid-glass grid grid-cols-2 gap-1 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('login');
                    setError(null);
                  }}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold transition-all ${
                    emailMode === 'login'
                      ? 'loid-liquid-btn text-[#F3F2F4]'
                      : 'text-[#9693A0] hover:text-[#F3F2F4]'
                  }`}
                >
                  Já tenho conta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('register');
                    setError(null);
                  }}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold transition-all ${
                    emailMode === 'register'
                      ? 'loid-liquid-btn text-[#F3F2F4]'
                      : 'text-[#9693A0] hover:text-[#F3F2F4]'
                  }`}
                >
                  Criar conta
                </button>
              </div>

              {emailMode === 'register' && (
                <div>
                  <label htmlFor="auth-display-name" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                    Seu nome <span className="text-[#9693A0]">(opcional)</span>
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    maxLength={48}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Iago Oliveira"
                    className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email-input" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                  E-mail
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="nome@dominio.com"
                  className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password-input" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                  Senha <span className="text-[#9693A0]">(mín. 6 caracteres)</span>
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#9693A0]" />
                  <input
                    id="auth-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={emailMode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Digite sua senha"
                    className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 pl-9 pr-10 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2 grid h-8 w-8 place-items-center rounded-lg text-[#9693A0] hover:text-[#F3F2F4]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {emailMode === 'register' && (
                <div>
                  <label htmlFor="auth-password-confirm-input" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                    Confirmar senha
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#9693A0]" />
                    <input
                      id="auth-password-confirm-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Repita a senha"
                      className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 pl-9 pr-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'phone' && (
            <>
              <div>
                <label htmlFor="auth-display-name" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                  Seu nome <span className="text-[#9693A0]">(opcional)</span>
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Iago Oliveira"
                  className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="auth-phone-input" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                  Número de telefone (com DDD)
                </label>
                <input
                  id="auth-phone-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(formatPhoneDisplay(e.target.value));
                    if (error) setError(null);
                  }}
                  placeholder="(11) 99999-9999"
                  className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>
            </>
          )}

          {tab === 'guest' && (
            <div className="space-y-3">
              <div>
                <label htmlFor="auth-display-name" className="mb-1 block text-xs font-medium text-[#D8D8E0]">
                  Seu apelido <span className="text-[#9693A0]">(opcional)</span>
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Iago"
                  className="h-10 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>
              <div className="loid-glass rounded-2xl px-3.5 py-3 text-xs leading-relaxed text-[#D8D8E0]">
                <div className="flex items-center gap-2 font-semibold text-[#F3F2F4]">
                  <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
                  <span>Acesso imediato sem cadastro</span>
                </div>
                <p className="mt-1 text-[11px] text-[#9693A0]">
                  Suas conversas e sites ficam salvos neste navegador e você pode entrar com Google ou E-mail e Senha quando quiser.
                </p>
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#C83249]/50 bg-[#C83249]/15 px-3 py-2 text-xs font-medium text-[#FFB4BF]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="loid-liquid-accent flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>
                  {tab === 'email'
                    ? emailMode === 'register'
                      ? 'Criar conta e Entrar'
                      : 'Entrar com E-mail e Senha'
                    : tab === 'phone'
                      ? 'Entrar com Telefone'
                      : 'Entrar como Convidado'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          {tab !== 'guest' && (
            <button
              type="button"
              onClick={handleGuestInstant}
              disabled={submitting || googleLoading}
              className="loid-liquid-btn flex min-h-[40px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-[#D8D8E0] hover:text-white disabled:opacity-60"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#E05267]" />
              <span>Entrar como Convidado agora</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
