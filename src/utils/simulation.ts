import {
  ALL_BETTING_OPTIONS,
  BETTING_OPTION_META,
  type SimulationRecommendation,
} from '../types.ts';

export const SIMULATION_TERMINAL_MESSAGES: readonly string[] = [
  'Initializing AI analysis engine...',
  'Loading historical game statistics...',
  'Analyzing available betting options...',
  'Calculating random probability distribution...',
  'Generating recommendation data...',
  'Synchronizing global recommendation engine...',
] as const;

export function getStatusLabelForScore(score: number): string {
  if (score >= 72) return 'High Variance Sample';
  if (score >= 58) return 'Moderate Sample Signal';
  return 'Speculative Sample Pick';
}

export function formatOptionDisplay(option: string): string {
  const normalized = option.trim().toUpperCase();
  const meta = BETTING_OPTION_META[normalized];
  if (meta) return meta.displayName;
  return normalized;
}

export function generateSimulatedRecommendations(
  availableOptions: string[] = [...ALL_BETTING_OPTIONS],
  rng: () => number = Math.random,
): SimulationRecommendation[] {
  const normalizedSet = new Set(
    availableOptions
      .map((opt) => opt.trim().toUpperCase())
      .filter((opt) => ALL_BETTING_OPTIONS.includes(opt)),
  );
  const pool =
    normalizedSet.size >= 3 ? Array.from(normalizedSet) : [...ALL_BETTING_OPTIONS];

  // Fisher-Yates shuffle to pick 3 distinct betting options
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const picked = pool.slice(0, 3);
  const scores = picked
    .map(() => Math.floor(42 + rng() * 48))
    .sort((a, b) => b - a);

  return picked.map((option, index) => ({
    rank: index + 1,
    option,
    displayOption: formatOptionDisplay(option),
    simulatedScore: scores[index],
    statusLabel: getStatusLabelForScore(scores[index]),
  }));
}

export function isMembershipExpired(
  expiryIso: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!expiryIso) return false;
  const expiry = new Date(expiryIso);
  if (Number.isNaN(expiry.getTime())) return false;
  return expiry.getTime() < now.getTime();
}

export function isUnlimitedLimit(dailyLimit: number): boolean {
  return dailyLimit < 0;
}

export function computeRemainingCredits(
  dailyLimit: number,
  analysesToday: number,
): number {
  if (isUnlimitedLimit(dailyLimit)) return Infinity;
  const safeLimit = Math.max(0, Math.floor(dailyLimit));
  const safeUsed = Math.max(0, Math.floor(analysesToday));
  return Math.max(0, safeLimit - safeUsed);
}

export function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

export function isValidHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateRoundId(sequenceNumber: number, now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const seq = String(Math.max(1, sequenceNumber)).padStart(4, '0');
  return `CT-${y}${m}${d}-${seq}`;
}

export function computeOptionFrequencies(
  historyOptionsList: string[][],
): Array<{ option: string; count: number; percentage: number }> {
  const counts = new Map<string, number>();
  let total = 0;

  for (const opt of ALL_BETTING_OPTIONS) {
    counts.set(opt, 0);
  }

  for (const options of historyOptionsList) {
    for (const opt of options) {
      const key = opt.trim().toUpperCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
      total += 1;
    }
  }

  return Array.from(counts.entries())
    .map(([option, count]) => ({
      option,
      count,
      percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count || a.option.localeCompare(b.option));
}

export function formatCountdown(expiresAtIso: string, nowMs: number = Date.now()): string {
  const target = new Date(expiresAtIso).getTime();
  if (Number.isNaN(target)) return '00:00';
  const remainingSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  const hours = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface IllustrativeStake {
  min: number;
  max: number;
  suggested: number;
  percent: number;
}

/**
 * Calculates an illustrative demo stake between 1% and 9% of the user's
 * sample capital (e.g., $100 to $900 when sampleCapital is $10,000),
 * scaled proportionally to the simulated score. For demonstration only.
 */
export function computeIllustrativeStake(
  simulatedScore: number,
  sampleCapital: number = 10000,
): IllustrativeStake {
  const safeCapital = Number.isFinite(sampleCapital) && sampleCapital > 0 ? sampleCapital : 10000;
  const min = Math.max(1, Math.round(safeCapital * 0.01));
  const max = Math.max(min, Math.round(safeCapital * 0.09));
  const clampedScore = Math.max(40, Math.min(90, Number.isFinite(simulatedScore) ? simulatedScore : 50));
  const ratio = (clampedScore - 40) / 50; // 0..1
  const rawSuggested = min + ratio * (max - min);
  const step = safeCapital >= 1000 ? 10 : 1;
  const rounded = Math.round(rawSuggested / step) * step;
  const suggested = Math.max(min, Math.min(max, rounded));
  const percent = Math.round((suggested / safeCapital) * 1000) / 10;
  return { min, max, suggested, percent };
}

