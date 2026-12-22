import { useState, type FormEvent } from 'react';
import { ShieldAlert, Eye, EyeOff, ArrowLeft, ShieldCheck, Crown, Lock, UserPlus, Send } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { AppSettings, PublicUser, SetupStatus } from '../types.ts';
import { MatrixBackground } from './MatrixBackground.tsx';

const STAGE_BACKDROP_URL = '/src/assets/images/carnival_login_stage_1797922622814.jpg';
const BRAND_EMBLEM_URL = '/src/assets/images/carnival_brand_emblem_1797922623339.jpg';

type AuthMode = 'user' | 'admin' | 'bootstrap' | 'forgot';

interface AuthViewProps {
  setupStatus: SetupStatus | null;
  initialMode?: 'user' | 'admin';
  sessionNotice?: string | null;
  onAuthenticated: (payload: { token: string; user: PublicUser; settings: AppSettings }) => void;
  onSetupComplete: () => void;
}

export function AuthView({
  setupStatus,
  initialMode = 'user',
  sessionNotice,
  onAuthenticated,
  onSetupComplete,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(
    setupStatus && !setupStatus.adminConfigured && initialMode === 'admin' ? 'bootstrap' : initialMode,
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');

  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);
  const [deniedKey, setDeniedKey] = useState(0);
  const [stageFailed, setStageFailed] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const triggerDenied = (message: string) => {
    setDeniedMessage(message);
    setDeniedKey((k) => k + 1);
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      triggerDenied('Please enter both username/email and password.');
      return;
    }
    setSubmitting(true);
    setDeniedMessage(null);
    try {
      const payload =
        mode === 'admin'
          ? await api.adminLogin({ identifier: identifier.trim(), password, rememberMe })
          : await api.login({ identifier: identifier.trim(), password, rememberMe });
      onAuthenticated({ token: payload.token, user: payload.user, settings: payload.settings });
    } catch (err) {
      triggerDenied(err instanceof ApiError ? err.message : 'Access denied. Unable to authenticate.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (adminPassword !== adminConfirm) {
      triggerDenied('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setDeniedMessage(null);
    try {
      const payload = await api.bootstrapAdmin({
        username: adminUsername.trim(),
        email: adminEmail.trim(),
        password: adminPassword,
      });
      onSetupComplete();
      onAuthenticated({ token: payload.token, user: payload.user, settings: payload.settings });
    } catch (err) {
      triggerDenied(err instanceof ApiError ? err.message : 'Could not initialize Super Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!forgotIdentifier.trim()) {
      triggerDenied('Enter your username or email to request a password reset.');
      return;
    }
    setSubmitting(true);
    setDeniedMessage(null);
    setForgotSuccess(null);
    try {
      const res = await api.forgotPassword(forgotIdentifier.trim());
      setForgotSuccess(res.message);
      setForgotIdentifier('');
    } catch (err) {
      triggerDenied(err instanceof ApiError ? err.message : 'Failed to submit reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setDeniedMessage(null);
    setForgotSuccess(null);
    setMode(next);
  };

  const needsInitialAdmin = setupStatus ? !setupStatus.adminConfigured : false;
  const brandName = setupStatus?.branding?.appName || 'Crazy Time AI Terminal';
  const brandLogo = setupStatus?.branding?.appLogoUrl || BRAND_EMBLEM_URL;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#10152B] text-white">
      {/* Carnival Game-Show Radial Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 12% 18%, rgba(232,62,145,0.22), transparent 36%), radial-gradient(circle at 86% 16%, rgba(255,200,61,0.2), transparent 34%), radial-gradient(circle at 50% 85%, rgba(22,139,234,0.22), transparent 44%), radial-gradient(circle at 88% 82%, rgba(135,55,213,0.24), transparent 38%)',
        }}
      />

      <MatrixBackground intensity="medium" />

      {/* Top decorative colour ribbon */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1.5 w-full"
        style={{
          background:
            'linear-gradient(90deg, #FFD12E 0%, #168BEA 18%, #8737D5 36%, #E83E91 54%, #24B849 72%, #E52336 88%, #FFC83D 100%)',
        }}
      />

      <div className="relative z-10 mx-auto grid min-h-[calc(100vh-6px)] max-w-6xl grid-cols-1 items-stretch gap-8 px-4 py-8 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8">
        {/* Left Game-Show Stage Panel */}
        <div className="hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-center animate-fade-in-up">
          <div className="flex items-center gap-4">
            {!emblemFailed ? (
              <img
                src={brandLogo}
                alt={brandName}
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-16 w-16 rounded-2xl border-2 border-[#FFC83D]/70 object-cover shadow-lg shadow-[#FFC83D]/25"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#FFC83D]/70 bg-gradient-to-br from-[#8737D5] to-[#168BEA]">
                <Crown className="h-8 w-8 text-[#FFC83D]" />
              </div>
            )}
            <div>
              <p className="font-mono text-xs font-semibold tracking-[0.22em] text-[#FFD12E] uppercase">
                Live Game-Show Style Terminal
              </p>
              <p className="font-display text-2xl font-extrabold tracking-tight text-white">
                {brandName}
              </p>
            </div>
          </div>

          <h1 className="mt-6 max-w-lg font-display text-4xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance] xl:text-5xl">
            Every Member Sees the Exact Same{' '}
            <span className="bg-gradient-to-r from-[#FFD12E] via-[#FFC83D] to-[#E83E91] bg-clip-text text-transparent">
              Global Round
            </span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#C3CBE0]">
            Vibrant carnival-inspired simulation dashboard synchronized in real time across every approved member account.
          </p>

          {/* 8-Color Mini Swatch Bar */}
          <div className="mt-5 flex items-center gap-2">
            {['#FFD12E', '#168BEA', '#8737D5', '#E83E91', '#0879D9', '#24B849', '#8737D5', '#E52336'].map(
              (hex, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="h-2.5 flex-1 rounded-full border border-white/25"
                  style={{ backgroundColor: hex }}
                />
              ),
            )}
          </div>

          {/* Stage Image Card with Gold Border */}
          <div className="gold-frame relative mt-7 overflow-hidden rounded-3xl bg-[#192444]">
            {!stageFailed ? (
              <img
                src={STAGE_BACKDROP_URL}
                alt="Luxury deep navy and gold game-show studio stage with illuminated arches"
                referrerPolicy="no-referrer"
                onError={() => setStageFailed(true)}
                className="aspect-[16/9] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-[#192444] via-[#202D4D] to-[#8737D5]/40">
                <Crown className="h-14 w-14 text-[#FFC83D]" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#10152B] via-[#10152B]/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="text-xs leading-relaxed text-[#E2E8F5]">
                All recommendations generated inside this terminal are randomized simulations for demonstration only. This platform has no connection to Evolution Gaming servers and cannot predict actual game outcomes.
              </p>
            </div>
          </div>
        </div>

        {/* Right Gold-Framed Auth Card */}
        <div className="flex flex-col items-center justify-center lg:col-span-6 animate-fade-in-up">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex flex-col items-center text-center lg:hidden">
            {!emblemFailed ? (
              <img
                src={brandLogo}
                alt={brandName}
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-16 w-16 rounded-2xl border-2 border-[#FFC83D] object-cover shadow-lg shadow-[#FFC83D]/30"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#FFC83D] bg-[#202D4D]">
                <Crown className="h-8 w-8 text-[#FFC83D]" />
              </div>
            )}
            <p className="mt-3 font-display text-2xl font-extrabold text-white">{brandName}</p>
          </div>

          <div className="show-card-elevated gold-frame w-full max-w-md rounded-3xl p-7 sm:p-8">
            {/* Mode Switch */}
            {mode !== 'forgot' && (
              <div className="mb-6 flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#10152B]/70 p-1.5">
                <button
                  type="button"
                  onClick={() => switchMode('user')}
                  className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'user'
                      ? 'bg-gradient-to-b from-[#FFE066] to-[#FFC83D] text-[#10152B] shadow'
                      : 'text-[#C3CBE0] hover:text-white'
                  }`}
                >
                  Member Login
                </button>
                <button
                  type="button"
                  onClick={() => switchMode(needsInitialAdmin ? 'bootstrap' : 'admin')}
                  className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'admin' || mode === 'bootstrap'
                      ? 'bg-gradient-to-r from-[#8737D5] to-[#E83E91] text-white shadow'
                      : 'text-[#C3CBE0] hover:text-white'
                  }`}
                >
                  {needsInitialAdmin ? 'Admin Setup' : 'Admin Portal'}
                </button>
              </div>
            )}

            {/* Header */}
            <div className="mb-6">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white">
                {mode === 'user' && 'Welcome to the Show'}
                {mode === 'admin' && 'Super Admin Control'}
                {mode === 'bootstrap' && 'Initialize Super Admin'}
                {mode === 'forgot' && 'Password Reset Request'}
              </h2>
              <p className="mt-1.5 text-sm text-[#C3CBE0]">
                {mode === 'user' && 'Sign in with your administrator-approved account.'}
                {mode === 'admin' && 'Protected control panel with full platform authority.'}
                {mode === 'bootstrap' &&
                  'Create the primary administrator account once. This setup locks permanently after submission.'}
                {mode === 'forgot' &&
                  'Submit your username or email so an administrator can reset your password.'}
              </p>
            </div>

            {sessionNotice && !deniedMessage && (
              <div className="mb-5 rounded-xl border border-[#168BEA]/50 bg-[#168BEA]/15 px-4 py-3 text-xs text-white">
                {sessionNotice}
              </div>
            )}

            {deniedMessage && (
              <div
                key={deniedKey}
                role="alert"
                className="animate-denied-shake mb-5 flex items-start gap-3 rounded-xl border border-[#E52336]/70 bg-[#E52336]/20 px-4 py-3.5 text-sm text-white"
              >
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FFD12E]" />
                <div>
                  <p className="font-mono text-xs font-bold tracking-wider text-[#FFD12E] uppercase">
                    Access Denied
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/95">
                    {deniedMessage.replace(/^Access denied\.\s*/i, '')}
                  </p>
                </div>
              </div>
            )}

            {forgotSuccess && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-[#24B849]/60 bg-[#24B849]/20 px-4 py-3.5 text-xs text-white">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6EE78C]" />
                <span>{forgotSuccess}</span>
              </div>
            )}

            {mode === 'user' && needsInitialAdmin && (
              <div className="mb-5 rounded-xl border border-[#FFC83D]/50 bg-[#8737D5]/25 px-4 py-3 text-xs text-white">
                No administrator account has been configured yet.{' '}
                <button
                  type="button"
                  onClick={() => switchMode('bootstrap')}
                  className="font-bold text-[#FFD12E] underline underline-offset-2 hover:text-white cursor-pointer"
                >
                  Initialize Super Admin
                </button>{' '}
                to create approved member accounts.
              </div>
            )}

            {(mode === 'user' || mode === 'admin') && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-identifier" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                    Username or Email
                  </label>
                  <input
                    id="auth-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={mode === 'admin' ? 'admin@example.com' : 'Enter username or email'}
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-3 text-sm text-white placeholder-[#7F8DB2] transition-colors focus:border-[#FFC83D] focus:outline-none focus:ring-2 focus:ring-[#FFC83D]/25"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-3 pr-11 text-sm text-white placeholder-[#7F8DB2] transition-colors focus:border-[#FFC83D] focus:outline-none focus:ring-2 focus:ring-[#FFC83D]/25"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#C3CBE0] hover:text-[#FFC83D] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-[#C3CBE0] select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-white/25 bg-[#10152B] accent-[#FFC83D]"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-semibold text-[#FFD12E] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                {mode === 'user' ? (
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-primary h-12 w-full px-3 text-xs uppercase tracking-wide whitespace-nowrap"
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      {submitting ? 'Authenticating...' : 'Login to Terminal'}
                    </button>
                    <a
                      href="https://t.me/crazytimehack999"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary h-12 w-full px-3 text-xs uppercase tracking-wide whitespace-nowrap"
                    >
                      <UserPlus className="h-4 w-4 shrink-0" />
                      Create Account
                    </a>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-premium mt-2 h-12 w-full text-sm uppercase tracking-wide"
                  >
                    <Lock className="h-4 w-4" />
                    {submitting ? 'Authenticating...' : 'Enter Admin Console'}
                  </button>
                )}
              </form>
            )}

            {mode === 'bootstrap' && (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="superadmin"
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-2.5 text-sm text-white placeholder-[#7F8DB2] focus:border-[#FFC83D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-2.5 text-sm text-white placeholder-[#7F8DB2] focus:border-[#FFC83D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                    Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Strong password"
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-2.5 text-sm text-white placeholder-[#7F8DB2] focus:border-[#FFC83D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminConfirm}
                    onChange={(e) => setAdminConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-2.5 text-sm text-white placeholder-[#7F8DB2] focus:border-[#FFC83D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-premium mt-2 h-12 w-full text-sm"
                >
                  {submitting ? 'Creating Super Admin...' : 'Create Super Admin Account'}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div className="rounded-2xl border border-[#3FA7FF]/45 bg-[#168BEA]/15 p-4 text-xs leading-relaxed text-white">
                  <div className="flex items-start gap-2.5">
                    <Send className="mt-0.5 h-4 w-4 shrink-0 text-[#58B4FF]" />
                    <p>
                      To reset your password, message{' '}
                      <a
                        href="https://t.me/nehayz"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#FFD12E] underline underline-offset-2 hover:text-white"
                      >
                        https://t.me/nehayz
                      </a>{' '}
                      on Telegram with your email.
                    </p>
                  </div>
                </div>
                <div>
                  <label htmlFor="forgot-id" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                    Username or Email
                  </label>
                  <input
                    id="forgot-id"
                    type="text"
                    required
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder="Enter account identifier"
                    className="w-full rounded-xl border border-white/15 bg-[#10152B] px-4 py-3 text-sm text-white placeholder-[#7F8DB2] focus:border-[#FFC83D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary h-12 w-full text-sm"
                >
                  {submitting ? 'Submitting...' : 'Submit Reset Request'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('user')}
                  className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#C3CBE0] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Login
                </button>
              </form>
            )}

            {/* Mobile disclaimer (preserving exact approved text) */}
            <p className="mt-6 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-[#C3CBE0] lg:hidden">
              AI-derived simulations; autonomous RNG, devoid of Evolution Gaming affiliation or infrastructural integration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
