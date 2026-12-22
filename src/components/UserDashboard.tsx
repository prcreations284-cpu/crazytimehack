import { useEffect, useState } from 'react';
import {
  LogOut,
  RotateCcw,
  Shield,
  Calendar,
  Activity,
  Info,
  Play,
  Clock,
  RefreshCw,
  Maximize2,
  X,
  DollarSign,
  Coins,
  Crosshair,
  Disc3,
  LayoutGrid,
  Crown,
  Check,
  User as UserIcon,
  History,
  CreditCard,
} from 'lucide-react';
import {
  ALL_BETTING_OPTIONS,
  BETTING_OPTION_META,
  type AnalysisRecord,
  type AppSettings,
  type GlobalRecommendationRound,
  type PublicUser,
} from '../types.ts';
import {
  computeIllustrativeStake,
  computeRemainingCredits,
  formatCountdown,
  isUnlimitedLimit,
} from '../utils/simulation.ts';
import { MatrixBackground } from './MatrixBackground.tsx';

const BRAND_EMBLEM_URL = '/src/assets/images/carnival_brand_emblem_1797922623339.jpg';

type DashSection = 'dashboard' | 'history' | 'membership' | 'profile';

interface UserDashboardProps {
  user: PublicUser;
  settings: AppSettings;
  history: AnalysisRecord[];
  currentRound: GlobalRecommendationRound | null;
  syncedRoundVisible: boolean;
  onStartHacking: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  actionError: string | null;
  isGenerating: boolean;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function renderOptionGlyph(option: string, darkText?: boolean) {
  const iconClass = `h-8 w-8 sm:h-9 sm:w-9 ${darkText ? 'text-[#10152B]' : 'text-white'}`;
  switch (option) {
    case '1':
    case '2':
    case '5':
    case '10':
      return (
        <span
          className={`font-display text-4xl font-extrabold leading-none tracking-tight sm:text-5xl ${
            darkText ? 'text-[#10152B]' : 'text-white'
          }`}
        >
          {option}
        </span>
      );
    case 'COIN FLIP':
      return <Coins className={iconClass} />;
    case 'CASH HUNT':
      return <Crosshair className={iconClass} />;
    case 'PACHINKO':
      return <LayoutGrid className={iconClass} />;
    case 'CRAZY TIME':
      return <Disc3 className={`${iconClass} animate-spin-slow`} />;
    default:
      return <Crown className={iconClass} />;
  }
}

export function UserDashboard({
  user,
  settings,
  history,
  currentRound,
  syncedRoundVisible,
  onStartHacking,
  onOpenAdmin,
  onLogout,
  actionError,
  isGenerating,
}: UserDashboardProps) {
  const [section, setSection] = useState<DashSection>('dashboard');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [popupOpen, setPopupOpen] = useState(false);
  const [sampleCapitalInput, setSampleCapitalInput] = useState('10000');
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!popupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popupOpen]);

  const parsedCapital = Number(sampleCapitalInput.replace(/[^0-9.]/g, ''));
  const sampleCapital = Number.isFinite(parsedCapital) && parsedCapital >= 100 ? parsedCapital : 10000;
  const rangeStake = computeIllustrativeStake(50, sampleCapital);

  const isAdmin = user.role === 'super_admin';
  const unlimited = isAdmin || isUnlimitedLimit(user.dailyAnalysisLimit);
  const remainingCreditsNum = computeRemainingCredits(user.dailyAnalysisLimit, user.analysesToday);
  const remainingLabel = unlimited ? 'Unlimited' : String(remainingCreditsNum);
  const creditsExhausted = !unlimited && remainingCreditsNum <= 0;
  const featureDisabled =
    (!settings.analysisFeatureEnabled || !settings.globalRecommendationsEnabled) && !isAdmin;

  const displayedRound = syncedRoundVisible && settings.globalRecommendationsEnabled ? currentRound : null;
  const countdownText = currentRound ? formatCountdown(currentRound.expiresAt, nowMs) : '—';

  const selectedMap = new Map<string, { rank: number; score: number; label: string }>();
  if (displayedRound) {
    for (const rec of displayedRound.recommendations) {
      selectedMap.set(rec.option.toUpperCase(), {
        rank: rec.rank,
        score: rec.simulatedScore,
        label: rec.statusLabel,
      });
    }
  }

  const brandLogo = settings.appLogoUrl || BRAND_EMBLEM_URL;

  const navItems: Array<{ id: DashSection; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'history', label: 'Analysis History' },
    { id: 'membership', label: 'Membership' },
    { id: 'profile', label: 'Profile' },
  ];

  const renderResultCards = (round: GlobalRecommendationRound, compact = false) => (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {round.recommendations.map((rec, idx) => {
        const meta = BETTING_OPTION_META[rec.option.toUpperCase()] ?? BETTING_OPTION_META['CRAZY TIME'];
        const stake = computeIllustrativeStake(rec.simulatedScore, sampleCapital);
        const textMain = meta.darkText ? 'text-[#10152B]' : 'text-white';
        const textSub = meta.darkText ? 'text-[#10152B]/75' : 'text-white/85';
        const panelBg = meta.darkText ? 'bg-[#10152B]/14 border-[#10152B]/20' : 'bg-[#10152B]/32 border-white/25';

        return (
          <div
            key={`${round.roundId}-${rec.option}-${idx}`}
            className="animate-fade-in-up rounded-3xl p-[2.5px] shadow-2xl"
            style={{
              background: 'linear-gradient(135deg, #FFF0A8 0%, #FFC83D 50%, #E5A000 100%)',
              animationDelay: `${idx * 80}ms`,
            }}
          >
            <div
              className={`glossy-sheen flex h-full flex-col justify-between rounded-[22px] ${compact ? 'p-5' : 'p-6'}`}
              style={{ background: meta.gradient }}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className={`font-mono tracking-wider uppercase ${textSub}`}>
                    Recommendation 0{rec.rank}
                  </span>
                  <span className={`font-mono text-[11px] whitespace-nowrap ${textSub}`}>
                    {round.roundId}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <div>
                    <p className={`text-xs font-bold uppercase tracking-wider ${textSub}`}>Bet On</p>
                    <p className={`mt-1 font-display text-3xl font-extrabold leading-tight tracking-tight ${textMain}`}>
                      {rec.displayOption}
                    </p>
                  </div>
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${panelBg}`}
                  >
                    {renderOptionGlyph(rec.option.toUpperCase(), meta.darkText)}
                  </div>
                </div>

                {/* Illustrative Stake Sizing ($100-$900 on $10,000 capital) */}
                <div className={`mt-4 rounded-2xl border px-4 py-3 ${panelBg}`}>
                  <div className={`flex items-center justify-between text-[11px] font-semibold ${textSub}`}>
                    <span>Demo Stake ({stake.percent}%)</span>
                    <span className="font-mono">
                      {formatUsd(stake.min)}–{formatUsd(stake.max)}
                    </span>
                  </div>
                  <p className={`mt-0.5 font-display text-2xl font-extrabold tabular-nums ${textMain}`}>
                    {formatUsd(stake.suggested)}
                  </p>
                  <p className={`text-[10px] font-medium ${textSub}`}>
                    Illustrative allocation on {formatUsd(sampleCapital)} capital
                  </p>
                </div>
              </div>

              <div className={`relative z-10 mt-5 space-y-2 border-t pt-4 ${meta.darkText ? 'border-[#10152B]/20' : 'border-white/25'}`}>
                <div className="flex items-baseline justify-between">
                  <span className={`text-xs font-bold uppercase tracking-wider ${textSub}`}>
                    Simulated Score
                  </span>
                  <span className={`font-display text-3xl font-extrabold tabular-nums ${textMain}`}>
                    {rec.simulatedScore}%
                  </span>
                </div>
                <div className={`h-2.5 w-full overflow-hidden rounded-full ${meta.darkText ? 'bg-[#10152B]/20' : 'bg-[#10152B]/35'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${meta.darkText ? 'bg-[#10152B]' : 'bg-[#FFD12E]'}`}
                    style={{ width: `${rec.simulatedScore}%` }}
                  />
                </div>
                <div className={`flex items-center justify-between text-[11px] font-semibold ${textSub}`}>
                  <span className="capitalize">Status: {round.status}</span>
                  <span>{rec.statusLabel}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="relative min-h-screen w-full bg-[#10152B] text-white">
      {/* Carnival Ambient Stage Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 10% 10%, rgba(232,62,145,0.16), transparent 36%), radial-gradient(circle at 90% 12%, rgba(255,200,61,0.15), transparent 34%), radial-gradient(circle at 50% 60%, rgba(22,139,234,0.14), transparent 45%), radial-gradient(circle at 85% 88%, rgba(135,55,213,0.18), transparent 38%)',
        }}
      />

      <MatrixBackground intensity="subtle" />

      {/* Top Colour Ribbon */}
      <div
        aria-hidden="true"
        className="relative z-40 h-1 w-full"
        style={{
          background:
            'linear-gradient(90deg, #FFD12E 0%, #168BEA 18%, #8737D5 36%, #E83E91 54%, #24B849 72%, #E52336 88%, #FFC83D 100%)',
        }}
      />

      {/* Clean 3-Zone Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#FFC83D]/25 bg-[#192444]/95 shadow-lg">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setSection('dashboard')}
            className="flex items-center gap-2.5 font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer sm:text-lg"
          >
            {!logoFailed ? (
              <img
                src={brandLogo}
                alt={settings.appName}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-9 w-9 rounded-xl border border-[#FFC83D]/70 object-cover shadow"
              />
            ) : (
              <Crown className="h-7 w-7 text-[#FFC83D]" />
            )}
            <span className="truncate max-w-[180px] sm:max-w-none">{settings.appName}</span>
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  section === item.id
                    ? 'text-[#FFD12E] underline decoration-[#FFD12E] decoration-2 underline-offset-8'
                    : 'text-[#C3CBE0] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-[#F4B4D8] transition-colors hover:text-[#FFD12E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Panel
              </button>
            )}
          </nav>

          {/* Logout Action */}
          <button
            type="button"
            onClick={onLogout}
            className="btn-danger px-3.5 py-2 text-xs whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>

        {/* Mobile Tab Navigation */}
        <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 px-4 py-2 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                section === item.id
                  ? 'bg-gradient-to-b from-[#FFE066] to-[#FFC83D] text-[#10152B]'
                  : 'bg-[#202D4D] text-[#C3CBE0]'
              }`}
            >
              {item.label}
            </button>
          ))}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="rounded-xl bg-[#8737D5] px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
        {/* Welcome Banner */}
        <section className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-[#FFD12E]">
              {user.membershipType} Membership · <span className="capitalize">{user.accountStatus}</span> · {user.email}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Welcome back, {user.username}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#C3CBE0]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#FFD12E]" />
              Expires {isAdmin ? 'Never' : formatShortDate(user.membershipExpiry)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#24B849]" />
              {settings.globalRecommendationsEnabled && settings.analysisFeatureEnabled
                ? 'Global Sync Active'
                : 'Engine Paused'}
            </span>
          </div>
        </section>

        {/* 5 Colourful Dashboard Information Cards */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div
            className="glossy-sheen rounded-2xl border border-[#FFC83D]/55 p-4 shadow-lg"
            style={{ background: 'linear-gradient(145deg, #9A48EE 0%, #6D28B8 100%)' }}
          >
            <p className="text-xs font-semibold text-white/85">Membership Status</p>
            <p className="mt-1.5 font-display text-xl font-extrabold text-[#FFD12E] sm:text-2xl">
              {user.membershipType}
            </p>
            <p className="mt-1 text-[11px] capitalize text-white/80">{user.accountStatus} access</p>
          </div>

          <div
            className="glossy-sheen rounded-2xl border border-white/25 p-4 shadow-lg"
            style={{ background: 'linear-gradient(145deg, #32D059 0%, #1B8F38 100%)' }}
          >
            <p className="text-xs font-semibold text-white/85">Daily Credits Left</p>
            <p className="mt-1.5 font-display text-xl font-extrabold text-white tabular-nums sm:text-2xl">
              {remainingLabel}
            </p>
            <p className="mt-1 text-[11px] text-white/85 tabular-nums">
              {unlimited ? `${user.analysesToday} used today` : `${user.analysesToday}/${user.dailyAnalysisLimit} used`}
            </p>
          </div>

          <div
            className="glossy-sheen rounded-2xl border border-white/25 p-4 shadow-lg"
            style={{ background: 'linear-gradient(145deg, #2D9DF7 0%, #0A63B5 100%)' }}
          >
            <p className="text-xs font-semibold text-white/85">Total Analyses</p>
            <p className="mt-1.5 font-display text-xl font-extrabold text-white tabular-nums sm:text-2xl">
              {user.totalAnalyses}
            </p>
            <p className="mt-1 text-[11px] text-white/85">Synced to account</p>
          </div>

          <div
            className="glossy-sheen rounded-2xl border border-white/25 p-4 shadow-lg"
            style={{ background: 'linear-gradient(145deg, #F558A4 0%, #B91E69 100%)' }}
          >
            <p className="text-xs font-semibold text-white/85">Current Round</p>
            <p className="mt-1.5 font-mono text-[13px] font-bold tracking-tight text-white whitespace-nowrap tabular-nums sm:text-base">
              {settings.globalRecommendationsEnabled && currentRound ? currentRound.roundId : 'Paused'}
            </p>
            <p className="mt-1 text-[11px] text-white/85">Shared by all users</p>
          </div>

          <div
            className="glossy-sheen col-span-2 rounded-2xl border border-[#FFF0A8]/70 p-4 shadow-lg sm:col-span-1"
            style={{ background: 'linear-gradient(145deg, #FFE066 0%, #F59E0B 100%)' }}
          >
            <p className="text-xs font-bold text-[#10152B]/80">Next Refresh</p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 font-display text-xl font-extrabold text-[#10152B] tabular-nums sm:text-2xl">
              <Clock className="h-5 w-5" />
              {settings.globalRecommendationsEnabled ? countdownText : '--:--'}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#10152B]/80">
              Every {settings.refreshIntervalMin} min
            </p>
          </div>
        </section>

        {/* === MAIN DASHBOARD VIEW === */}
        {section === 'dashboard' && (
          <>
            {/* Centerpiece START HACKING Show Stage */}
            <section className="show-card-elevated gold-frame relative overflow-hidden rounded-3xl px-6 py-10 text-center sm:px-10 sm:py-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 45%, rgba(255,200,61,0.2), transparent 56%), radial-gradient(circle at 12% 85%, rgba(232,62,145,0.16), transparent 40%), radial-gradient(circle at 88% 15%, rgba(22,139,234,0.18), transparent 40%)',
                }}
              />

              <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center">
                <p className="font-mono text-xs font-bold tracking-[0.22em] text-[#FFD12E] uppercase">
                  Global Synchronized Round Engine
                </p>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white [text-wrap:balance] sm:text-4xl">
                  Reveal the Live Shared Simulation Round
                </h2>
                <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#C3CBE0]">
                  Tap below to launch the {settings.animationDurationSec}-second wheel scan and reveal the exact same three randomized picks shared by every member for round{' '}
                  <span className="font-mono font-bold text-[#FFD12E] whitespace-nowrap">
                    {currentRound?.roundId ?? 'active'}
                  </span>.
                </p>

                {actionError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-[#E52336]/70 bg-[#E52336]/20 px-4 py-2.5 text-xs font-medium text-white"
                  >
                    {actionError}
                  </div>
                )}

                <div className="mt-7">
                  <button
                    type="button"
                    onClick={onStartHacking}
                    disabled={isGenerating || creditsExhausted || featureDisabled}
                    className={`btn-primary h-20 rounded-2xl border-2 border-[#FFF0A8] px-12 text-xl font-extrabold tracking-wider uppercase sm:h-22 sm:px-16 sm:text-2xl ${
                      !creditsExhausted && !featureDisabled ? 'animate-start-hacking' : ''
                    }`}
                  >
                    <Play className="h-6 w-6 fill-current" />
                    <span className="whitespace-nowrap">START HACKING</span>
                  </button>
                </div>

                {creditsExhausted && (
                  <p className="mt-4 text-xs font-semibold text-[#FFD12E]">
                    Daily analysis limit reached ({user.dailyAnalysisLimit}/{user.dailyAnalysisLimit}). Credits reset at 00:00 UTC.
                  </p>
                )}

                {featureDisabled && (
                  <p className="mt-4 text-xs font-semibold text-[#FFD12E]">
                    The simulation engine or global recommendations are currently paused by an administrator.
                  </p>
                )}

                <div className="mt-7 inline-flex items-start gap-2 rounded-2xl border border-[#FFC83D]/25 bg-[#10152B]/70 px-4 py-2.5 text-left text-[11px] leading-relaxed text-[#C3CBE0]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FFD12E]" />
                  <span>
                    <strong className="font-bold text-white">Simulation Notice:</strong> This platform constitutes a centrally orchestrated stochastic emulation environment, operating exclusively for recreational demonstrative purposes, devoid of unauthorised system penetration, proprietary backend interception, concealed infrastructural accessibility, or deterministic wagering assurances.
                  </span>
                </div>
              </div>
            </section>

            {/* Three Large Colourful Recommendation Result Cards */}
            <section aria-labelledby="recommendations-heading" className="space-y-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                  <h2 id="recommendations-heading" className="font-display text-2xl font-extrabold text-white">
                    Global Synchronized Recommendations
                  </h2>
                  <p className="mt-0.5 text-xs text-[#C3CBE0]">
                    {displayedRound
                      ? `Round ${displayedRound.roundId} · Generated ${formatDateTime(displayedRound.generatedAt)} · Refreshes in ${countdownText}`
                      : 'Press START HACKING above to reveal the three active global recommendation cards.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-[#FFC83D]/35 bg-[#192444] px-3 py-2 text-xs">
                    <DollarSign className="h-3.5 w-3.5 text-[#FFD12E]" />
                    <label htmlFor="sample-capital-input" className="font-semibold text-[#C3CBE0] whitespace-nowrap">
                      Capital:
                    </label>
                    <input
                      id="sample-capital-input"
                      type="number"
                      min={100}
                      step={500}
                      value={sampleCapitalInput}
                      onChange={(e) => setSampleCapitalInput(e.target.value)}
                      className="w-24 rounded-lg border border-white/15 bg-[#10152B] px-2 py-0.5 font-mono text-xs font-bold text-[#FFD12E] focus:border-[#FFC83D] focus:outline-none"
                    />
                    <span className="hidden font-mono text-[11px] text-[#C3CBE0] whitespace-nowrap sm:inline">
                      ({formatUsd(rangeStake.min)}–{formatUsd(rangeStake.max)})
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPopupOpen(true)}
                    disabled={!displayedRound}
                    className="btn-secondary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Open Popup
                  </button>

                  {displayedRound && (
                    <button
                      type="button"
                      onClick={onStartHacking}
                      disabled={isGenerating || creditsExhausted || featureDisabled}
                      className="btn-premium px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-Sync
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-[#C3CBE0]">
                Illustrative stake range: <span className="font-mono font-bold text-[#FFD12E]">{formatUsd(rangeStake.min)} to {formatUsd(rangeStake.max)}</span> per bet (1%–9% of {formatUsd(sampleCapital)} sample capital). Simulated values only, not real win probabilities.
              </p>

              {displayedRound ? (
                renderResultCards(displayedRound)
              ) : (
                <div className="show-panel flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
                  <RefreshCw className="h-9 w-9 text-[#FFC83D]/70" />
                  <p className="mt-3 font-display text-lg font-bold text-white">
                    Ready to Reveal Global Round
                  </p>
                  <p className="mt-1 max-w-md text-xs text-[#C3CBE0]">
                    Click START HACKING to run the colourful prize-wheel scan and reveal the synchronized picks shared by every user.
                  </p>
                </div>
              )}
            </section>

            {/* All 8 Colourful Betting-Style Option Cards */}
            <section aria-labelledby="all-options-heading" className="space-y-4 pb-6">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 id="all-options-heading" className="font-display text-2xl font-extrabold text-white">
                    All Eight Simulation Sectors
                  </h2>
                  <p className="mt-0.5 text-xs text-[#C3CBE0]">
                    Highlighted cards mark the three currently selected picks for round{' '}
                    <span className="font-mono text-[#FFD12E]">
                      {currentRound?.roundId ?? 'active'}
                    </span>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {ALL_BETTING_OPTIONS.map((opt) => {
                  const meta = BETTING_OPTION_META[opt];
                  const match = selectedMap.get(opt);
                  const textMain = meta.darkText ? 'text-[#10152B]' : 'text-white';
                  const textSub = meta.darkText ? 'text-[#10152B]/80' : 'text-white/85';

                  return (
                    <div
                      key={opt}
                      className={`glossy-sheen relative flex flex-col justify-between rounded-2xl p-4 transition-all duration-200 hover:-translate-y-1 hover:brightness-105 sm:p-5 ${
                        match
                          ? 'ring-3 ring-[#FFC83D] shadow-xl shadow-[#FFC83D]/30'
                          : 'border border-white/20 shadow-lg opacity-90 hover:opacity-100'
                      }`}
                      style={{ background: meta.gradient }}
                    >
                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <span className={`font-display text-xs font-extrabold uppercase tracking-wider ${textSub}`}>
                          {meta.category === 'number' ? 'Number' : 'Bonus'}
                        </span>
                        {match && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#10152B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFD12E]">
                            <Check className="h-3 w-3" />
                            #{match.rank}
                          </span>
                        )}
                      </div>

                      <div className="relative z-10 my-4 flex flex-col items-center justify-center text-center">
                        <div
                          className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${
                            meta.darkText
                              ? 'border-[#10152B]/20 bg-[#10152B]/12'
                              : 'border-white/30 bg-[#10152B]/25'
                          }`}
                        >
                          {renderOptionGlyph(opt, meta.darkText)}
                        </div>
                        <p className={`mt-3 font-display text-lg font-extrabold tracking-tight ${textMain}`}>
                          {meta.displayName}
                        </p>
                      </div>

                      <div
                        className={`relative z-10 border-t pt-2.5 text-center font-mono text-xs font-bold ${
                          meta.darkText ? 'border-[#10152B]/20' : 'border-white/25'
                        } ${textMain}`}
                      >
                        {match ? (
                          <span>Simulated: {match.score}%</span>
                        ) : (
                          <span className={textSub}>Not selected</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* === ANALYSIS HISTORY TAB === */}
        {section === 'history' && (
          <section className="space-y-4 pb-8">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white">
                <History className="h-5 w-5 text-[#FFD12E]" />
                Analysis History
              </h2>
              <span className="font-mono text-xs font-bold text-[#C3CBE0] tabular-nums">
                {history.length} {history.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div className="show-panel overflow-hidden rounded-3xl">
              {history.length === 0 ? (
                <div className="px-6 py-14 text-center text-sm text-[#C3CBE0]">
                  No analysis scans recorded yet. Return to Dashboard and click START HACKING.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#FFC83D]/25 bg-[#192444] text-[#FFD12E]">
                        <th className="px-5 py-3.5 font-bold">Round ID</th>
                        <th className="px-5 py-3.5 font-bold">Global Picks</th>
                        <th className="px-5 py-3.5 font-bold">Simulated Scores</th>
                        <th className="px-5 py-3.5 text-right font-bold">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {history.map((record) => (
                        <tr key={record.id} className="hover:bg-white/[0.04]">
                          <td className="px-5 py-3.5 font-mono font-bold text-[#FFD12E] tabular-nums">
                            {record.roundId}
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-white">
                            {record.generatedOptions.join('  ·  ')}
                          </td>
                          <td className="px-5 py-3.5 font-mono font-bold text-[#6EE78C] tabular-nums">
                            {record.simulatedScores.map((s) => `${s}%`).join(' / ')}
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono text-[#C3CBE0] tabular-nums">
                            {formatDateTime(record.generatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* === MEMBERSHIP TAB === */}
        {section === 'membership' && (
          <section className="space-y-6 pb-8">
            <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white">
              <CreditCard className="h-5 w-5 text-[#FFD12E]" />
              Membership Overview
            </h2>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div
                className="glossy-sheen rounded-3xl border border-[#FFC83D]/60 p-6 shadow-xl"
                style={{ background: 'linear-gradient(145deg, #9A48EE 0%, #5B1DA0 100%)' }}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-white/80">Current Plan</p>
                <p className="mt-2 font-display text-4xl font-extrabold text-[#FFD12E]">
                  {user.membershipType}
                </p>
                <p className="mt-2 text-xs text-white/85 capitalize">Status: {user.accountStatus}</p>
              </div>
              <div
                className="glossy-sheen rounded-3xl border border-white/25 p-6 shadow-xl"
                style={{ background: 'linear-gradient(145deg, #32D059 0%, #178A34 100%)' }}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-white/80">Daily Quota</p>
                <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                  {unlimited ? 'Unlimited' : `${user.dailyAnalysisLimit}/day`}
                </p>
                <p className="mt-2 text-xs text-white/85 tabular-nums">
                  {user.analysesToday} used today
                </p>
              </div>
              <div
                className="glossy-sheen rounded-3xl border border-white/25 p-6 shadow-xl"
                style={{ background: 'linear-gradient(145deg, #2D9DF7 0%, #0A5FAE 100%)' }}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-white/80">Expiration Date</p>
                <p className="mt-2 font-display text-3xl font-extrabold text-white">
                  {isAdmin ? 'Never' : formatShortDate(user.membershipExpiry)}
                </p>
                <p className="mt-2 text-xs text-white/85">Contact admin to upgrade or extend</p>
              </div>
            </div>
          </section>
        )}

        {/* === PROFILE TAB === */}
        {section === 'profile' && (
          <section className="space-y-6 pb-8">
            <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white">
              <UserIcon className="h-5 w-5 text-[#FFD12E]" />
              Account Profile
            </h2>
            <div className="show-card-elevated gold-frame grid grid-cols-1 gap-6 rounded-3xl p-6 sm:grid-cols-2 sm:p-8">
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Username</p>
                <p className="mt-1 font-display text-xl font-bold text-white">{user.username}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Email Address</p>
                <p className="mt-1 text-lg font-semibold text-white">{user.email}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Role</p>
                <p className="mt-1 font-bold text-[#FFD12E]">
                  {user.role === 'super_admin' ? 'Super Administrator' : 'Approved Member'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Session Persistence</p>
                <p className="mt-1 font-semibold text-[#6EE78C]">Persistent (active until logout or admin revocation)</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Member Since</p>
                <p className="mt-1 font-mono text-sm text-white">{formatShortDate(user.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#C3CBE0]">Last Login</p>
                <p className="mt-1 font-mono text-sm text-white">{formatDateTime(user.lastLoginAt)}</p>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* POP-UP SCREEN MODAL FOR GLOBAL SYNCHRONIZED RECOMMENDATIONS */}
      {popupOpen && displayedRound && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global Synchronized Recommendations Popup"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#10152B]/90 p-4 sm:p-6"
          onClick={() => setPopupOpen(false)}
        >
          <div
            className="gold-frame relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-[#192444] p-5 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-5 sm:flex-row sm:items-center">
              <div>
                <p className="font-mono text-xs font-bold tracking-[0.2em] text-[#FFD12E] uppercase">
                  Live Synchronized Popup
                </p>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                  Global Synchronized Recommendations
                </h2>
                <p className="mt-1 font-mono text-xs text-[#C3CBE0]">
                  Round {displayedRound.roundId} · Refreshes in{' '}
                  <span className="font-bold text-[#FFD12E]">{countdownText}</span> · Every {settings.refreshIntervalMin} min
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFC83D]/35 bg-[#10152B] px-3 py-2 text-xs">
                  <DollarSign className="h-3.5 w-3.5 text-[#FFD12E]" />
                  <input
                    type="number"
                    min={100}
                    step={500}
                    aria-label="Popup sample capital"
                    value={sampleCapitalInput}
                    onChange={(e) => setSampleCapitalInput(e.target.value)}
                    className="w-24 bg-transparent font-mono text-xs font-bold text-[#FFD12E] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={onStartHacking}
                  disabled={isGenerating || creditsExhausted || featureDisabled}
                  className="btn-premium px-4 py-2 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Re-Sync
                </button>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  aria-label="Close popup"
                  className="btn-danger h-9 w-9 p-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-6">
              {renderResultCards(displayedRound, true)}
            </div>

            <p className="mt-5 text-center text-xs text-[#C3CBE0]">
              Demo stake guide: <span className="font-mono font-bold text-[#FFD12E]">{formatUsd(rangeStake.min)}–{formatUsd(rangeStake.max)}</span> per bet on {formatUsd(sampleCapital)} sample capital (1%–9%). Simulated values only — no guaranteed outcomes.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
