import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Crosshair,
  Crown,
  Disc3,
  DollarSign,
  Globe2,
  LayoutGrid,
  Radio,
  RefreshCw,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_BETTING_OPTIONS,
  BETTING_OPTION_META,
  type GlobalRecommendationRound,
} from '../types.ts';
import { computeIllustrativeStake, formatCountdown } from '../utils/simulation.ts';

interface FloatingRoundWidgetProps {
  currentRound: GlobalRecommendationRound | null;
  enabled: boolean;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onGenerateNewRound?: () => Promise<void>;
}

function OptionMiniIcon({ option, dark }: { option: string; dark?: boolean }) {
  const colorClass = dark ? 'text-[#10152B]' : 'text-white';
  if (option === '1' || option === '2' || option === '5' || option === '10') {
    return (
      <span className={`font-display text-lg font-extrabold leading-none ${colorClass}`}>
        {option}
      </span>
    );
  }
  if (option === 'COIN FLIP') return <Coins className={`h-4 w-4 ${colorClass}`} />;
  if (option === 'CASH HUNT') return <Crosshair className={`h-4 w-4 ${colorClass}`} />;
  if (option === 'PACHINKO') return <LayoutGrid className={`h-4 w-4 ${colorClass}`} />;
  if (option === 'CRAZY TIME') return <Disc3 className={`h-4 w-4 ${colorClass}`} />;
  return <Crown className={`h-4 w-4 ${colorClass}`} />;
}

export function FloatingRoundWidget({
  currentRound,
  enabled,
  isAdmin,
  onRefresh,
  onGenerateNewRound,
}: FloatingRoundWidgetProps) {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [sampleCapital, setSampleCapital] = useState<number>(10000);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setSyncMessage(null);
    try {
      await onRefresh();
      const timeLabel = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setSyncMessage(`Refreshed at ${timeLabel}`);
    } catch {
      setSyncMessage('Unable to refresh right now.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleGenerate = async () => {
    if (!onGenerateNewRound || generating) return;
    setGenerating(true);
    setSyncMessage(null);
    try {
      await onGenerateNewRound();
      setSyncMessage('Published new global round.');
    } catch {
      setSyncMessage('Failed to generate round.');
    } finally {
      setGenerating(false);
    }
  };

  const safeCapital = Number.isFinite(sampleCapital) && sampleCapital > 0 ? sampleCapital : 10000;
  const recMap = new Map(
    (currentRound?.recommendations ?? []).map((r) => [r.option.toUpperCase(), r]),
  );
  const countdown = currentRound ? formatCountdown(currentRound.expiresAt, nowMs) : '--:--';

  return (
    <>
      {/* Mobile backdrop when floating panel is expanded */}
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-[#090D1D]/70 sm:hidden"
        />
      )}

      {/* Expanded Floating Screen */}
      {open && (
        <section
          role="dialog"
          aria-label="Active Global Round Floating Screen"
          className="show-card-elevated gold-frame animate-fade-in-up fixed inset-x-3 bottom-[5.5rem] z-50 flex max-h-[76vh] flex-col overflow-hidden rounded-2xl sm:inset-x-auto sm:right-5 sm:bottom-[5.75rem] sm:w-[490px] sm:max-h-[calc(100vh-7.25rem)]"
        >
          {/* Colour Ribbon */}
          <div
            className="h-1 w-full shrink-0"
            style={{
              background:
                'linear-gradient(90deg, #FFD12E 0%, #168BEA 16%, #8737D5 32%, #E83E91 48%, #0879D9 64%, #24B849 82%, #E52336 100%)',
            }}
          />

          {/* Floating Screen Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#FFC83D]/25 bg-[#192444] px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3FDA66] opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#24B849]" />
                </span>
                <h2 className="truncate font-display text-base font-extrabold text-white">
                  Active Global Round
                </h2>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#C3CBE0]">
                <span className="font-bold text-[#FFC83D]">
                  {currentRound?.roundId ?? 'Syncing...'}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3 text-[#FFD12E]" />
                  {countdown}
                </span>
                {currentRound && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3 w-3 text-[#3FA7FF]" />
                    {currentRound.viewerCount}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Refresh active global round"
                className="btn-secondary px-2.5 py-1.5 text-xs whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close floating round screen"
                className="cursor-pointer rounded-xl border border-white/15 bg-[#10152B] p-1.5 text-[#C3CBE0] transition-colors hover:border-[#FFC83D]/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
            {/* Status Row & Admin Quick Action */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-[#FFC83D]/25 bg-[#10152B] px-2.5 py-1.5 text-xs">
                <DollarSign className="h-3.5 w-3.5 text-[#FFC83D]" />
                <label htmlFor="float-capital" className="text-[11px] font-semibold text-[#C3CBE0]">
                  Capital
                </label>
                <input
                  id="float-capital"
                  type="number"
                  min={100}
                  step={100}
                  value={sampleCapital}
                  onChange={(e) => setSampleCapital(Number(e.target.value))}
                  className="w-20 bg-transparent font-mono text-xs font-bold text-[#FFD12E] outline-none tabular-nums"
                />
              </div>

              {isAdmin && onGenerateNewRound && (
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={generating}
                  className="btn-primary px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {generating ? 'Publishing...' : 'New Round'}
                </button>
              )}
            </div>

            {syncMessage && (
              <p className="rounded-xl border border-[#3FA7FF]/35 bg-[#168BEA]/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#BAE6FD]">
                {syncMessage}
              </p>
            )}

            {!enabled ? (
              <div className="rounded-2xl border border-[#FFC83D]/25 bg-[#10152B]/70 px-4 py-8 text-center">
                <Globe2 className="mx-auto h-7 w-7 text-[#FFC83D]/70" />
                <p className="mt-2 font-display text-sm font-bold text-white">
                  Global Recommendations Paused
                </p>
                <p className="mt-1 text-xs text-[#C3CBE0]">
                  An administrator has temporarily paused global recommendations.
                </p>
              </div>
            ) : !currentRound ? (
              <div className="rounded-2xl border border-[#FFC83D]/25 bg-[#10152B]/70 px-4 py-8 text-center">
                <p className="font-display text-sm font-bold text-white">No Active Round Yet</p>
                <p className="mt-1 text-xs text-[#C3CBE0]">
                  Press Refresh above to fetch the latest synchronized round.
                </p>
              </div>
            ) : (
              <>
                {/* Top 3 Active Predictions */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFC83D]">
                      Top 3 Predictions
                    </h3>
                    <span className="font-mono text-[10px] text-[#C3CBE0]">
                      Demo Stake: ${Math.round(safeCapital * 0.01).toLocaleString()}–$
                      {Math.round(safeCapital * 0.09).toLocaleString()}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {currentRound.recommendations.map((rec) => {
                      const meta = BETTING_OPTION_META[rec.option];
                      const dark = Boolean(meta?.darkText);
                      const stake = computeIllustrativeStake(rec.simulatedScore, safeCapital);
                      return (
                        <div
                          key={rec.rank}
                          className="glossy-sheen flex items-center justify-between gap-3 rounded-2xl border-2 border-[#FFC83D]/75 px-3.5 py-2.5 shadow-lg"
                          style={{
                            background: meta?.gradient ?? 'linear-gradient(145deg, #273760, #1D2948)',
                            color: dark ? '#10152B' : '#FFFFFF',
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                                dark
                                  ? 'border-[#10152B]/25 bg-[#10152B]/12'
                                  : 'border-white/30 bg-white/15'
                              }`}
                            >
                              <OptionMiniIcon option={rec.option} dark={dark} />
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                                  dark ? 'text-[#3A2B00]' : 'text-white/85'
                                }`}
                              >
                                Prediction 0{rec.rank}
                              </p>
                              <p className="truncate font-display text-lg font-extrabold leading-tight">
                                {rec.displayOption}
                              </p>
                              <p
                                className={`font-mono text-[11px] font-semibold tabular-nums ${
                                  dark ? 'text-[#3A2B00]' : 'text-white/90'
                                }`}
                              >
                                Demo Stake: ${stake.suggested.toLocaleString()} ({stake.percent}%)
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p
                              className={`font-mono text-[10px] font-bold uppercase ${
                                dark ? 'text-[#3A2B00]' : 'text-white/80'
                              }`}
                            >
                              Score
                            </p>
                            <p className="font-display text-2xl font-extrabold leading-none tabular-nums">
                              {rec.simulatedScore}%
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* All 8 Betting Options Status Grid */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFC83D]">
                      All 8 Predictions Overview
                    </h3>
                    <span className="font-mono text-[10px] text-[#C3CBE0]">3 Active</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {ALL_BETTING_OPTIONS.map((opt) => {
                      const meta = BETTING_OPTION_META[opt];
                      const pick = recMap.get(opt.toUpperCase());
                      const selected = Boolean(pick);
                      const dark = Boolean(meta?.darkText);
                      return (
                        <div
                          key={opt}
                          className={`relative rounded-xl border p-2 transition-all ${
                            selected
                              ? 'border-[#FFC83D] shadow-[0_0_14px_rgba(255,200,61,0.35)]'
                              : 'border-white/12 opacity-60'
                          }`}
                          style={{
                            background: meta?.gradient ?? '#202D4D',
                            color: dark ? '#10152B' : '#FFFFFF',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-display text-[11px] font-extrabold">
                              {meta?.displayName ?? opt}
                            </span>
                            {selected && pick && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#10152B] px-1 py-0.5 font-mono text-[9px] font-bold text-[#FFD12E]">
                                <Check className="h-2.5 w-2.5" />#{pick.rank}
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 font-mono text-[10px] font-bold tabular-nums ${
                              dark ? 'text-[#3A2B00]' : 'text-white/90'
                            }`}
                          >
                            {selected && pick ? `${pick.simulatedScore}%` : '—'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <p className="rounded-xl border border-white/10 bg-[#10152B]/65 px-3 py-2 text-center text-[10px] leading-relaxed text-[#C3CBE0]">
              Simulated values only — synchronized across all users. Not affiliated with Evolution Gaming.
            </p>
          </div>
        </section>
      )}

      {/* Persistent Floating Action Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Close Active Global Round screen' : 'Open Active Global Round screen'}
        className="gold-frame fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] cursor-pointer items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#8737D5] via-[#6D28B8] to-[#192444] px-4 py-3 text-left text-white shadow-[0_12px_32px_rgba(6,10,26,0.65),0_0_24px_rgba(255,200,61,0.32)] transition-transform hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5 sm:right-5 sm:bottom-5"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE066] to-[#E5A000] text-[#10152B] shadow">
          <Radio className={`h-4 w-4 ${open ? '' : 'animate-pulse'}`} />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-display text-xs font-extrabold tracking-wide text-white sm:text-sm">
            Active Global Round
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#FFD12E] tabular-nums">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#3FDA66]" />
            <span>{countdown}</span>
            {currentRound && (
              <span className="hidden truncate text-[#C3CBE0] sm:inline">
                · {currentRound.roundId}
              </span>
            )}
          </span>
        </span>
      </button>
    </>
  );
}
