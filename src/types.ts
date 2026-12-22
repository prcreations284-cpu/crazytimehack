export type UserRole = 'user' | 'super_admin';
export type AccountStatus = 'active' | 'blocked' | 'inactive' | 'expired';
export type ThemeMode = 'obsidian' | 'dark' | 'midnight';

export interface BettingOptionInfo {
  name: string;
  displayName: string;
  category: 'number' | 'bonus';
  accent: 'green' | 'purple' | 'blue';
  hex: string;
  secondaryHex: string;
  gradient: string;
  darkText?: boolean;
  wheelSegments: number;
  note: string;
}

export const ALL_BETTING_OPTIONS: readonly string[] = [
  '1',
  '2',
  '5',
  '10',
  'COIN FLIP',
  'CASH HUNT',
  'PACHINKO',
  'CRAZY TIME',
] as const;

export const BETTING_OPTION_META: Record<string, BettingOptionInfo> = {
  '1': {
    name: '1',
    displayName: 'NUMBER 1',
    category: 'number',
    accent: 'blue',
    hex: '#FFD12E',
    secondaryHex: '#E8A800',
    gradient: 'linear-gradient(145deg, #FFE162 0%, #FFD12E 52%, #E5A000 100%)',
    darkText: true,
    wheelSegments: 21,
    note: 'Yellow numeric sector (simulated pick)',
  },
  '2': {
    name: '2',
    displayName: 'NUMBER 2',
    category: 'number',
    accent: 'blue',
    hex: '#168BEA',
    secondaryHex: '#0B5FA8',
    gradient: 'linear-gradient(145deg, #3FA7FF 0%, #168BEA 55%, #0D62B0 100%)',
    wheelSegments: 13,
    note: 'Blue numeric sector (simulated pick)',
  },
  '5': {
    name: '5',
    displayName: 'NUMBER 5',
    category: 'number',
    accent: 'purple',
    hex: '#8737D5',
    secondaryHex: '#591B9B',
    gradient: 'linear-gradient(145deg, #A95DF2 0%, #8737D5 55%, #5C1CA1 100%)',
    wheelSegments: 7,
    note: 'Purple numeric sector (simulated pick)',
  },
  '10': {
    name: '10',
    displayName: 'NUMBER 10',
    category: 'number',
    accent: 'purple',
    hex: '#E83E91',
    secondaryHex: '#B01E67',
    gradient: 'linear-gradient(145deg, #FF64B0 0%, #E83E91 55%, #B51D69 100%)',
    wheelSegments: 4,
    note: 'Pink numeric sector (simulated pick)',
  },
  'COIN FLIP': {
    name: 'COIN FLIP',
    displayName: 'COIN FLIP',
    category: 'bonus',
    accent: 'blue',
    hex: '#0879D9',
    secondaryHex: '#064B8E',
    gradient: 'linear-gradient(145deg, #2798F7 0%, #0879D9 55%, #054E91 100%)',
    wheelSegments: 4,
    note: 'Blue bonus simulation pick',
  },
  'CASH HUNT': {
    name: 'CASH HUNT',
    displayName: 'CASH HUNT',
    category: 'bonus',
    accent: 'green',
    hex: '#24B849',
    secondaryHex: '#147A2D',
    gradient: 'linear-gradient(145deg, #3FDA66 0%, #24B849 55%, #168231 100%)',
    wheelSegments: 2,
    note: 'Green bonus simulation pick',
  },
  PACHINKO: {
    name: 'PACHINKO',
    displayName: 'PACHINKO',
    category: 'bonus',
    accent: 'purple',
    hex: '#8737D5',
    secondaryHex: '#511A8C',
    gradient: 'linear-gradient(145deg, #B266FF 0%, #8737D5 55%, #511A8C 100%)',
    wheelSegments: 2,
    note: 'Purple bonus simulation pick',
  },
  'CRAZY TIME': {
    name: 'CRAZY TIME',
    displayName: 'CRAZY TIME',
    category: 'bonus',
    accent: 'purple',
    hex: '#E52336',
    secondaryHex: '#9C0F1D',
    gradient: 'linear-gradient(145deg, #FF4B5C 0%, #E52336 55%, #A3101F 100%)',
    wheelSegments: 1,
    note: 'Red flagship bonus simulation pick',
  },
};

export interface MembershipPlan {
  id: number;
  planName: string;
  dailyLimit: number; // -1 means Unlimited
  durationDays: number;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface PublicUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  membershipType: string;
  membershipExpiry: string;
  dailyAnalysisLimit: number; // -1 means Unlimited
  analysesToday: number;
  totalAnalyses: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SimulationRecommendation {
  rank: number;
  option: string;
  displayOption: string;
  simulatedScore: number;
  statusLabel: string;
}

export interface GlobalRecommendationRound {
  id: number;
  roundId: string;
  generatedOptions: string[];
  simulatedScores: number[];
  recommendations: SimulationRecommendation[];
  generatedAt: string;
  expiresAt: string;
  status: 'active' | 'expired' | 'archived';
  viewerCount: number;
}

export interface AnalysisRecord {
  id: number;
  userId: number;
  username?: string;
  roundId: string;
  generatedOptions: string[];
  simulatedScores: number[];
  recommendations: SimulationRecommendation[];
  generatedAt: string;
}

export interface AppSettings {
  appName: string;
  appLogoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  themeMode: ThemeMode;
  animationDurationSec: number;
  refreshIntervalMin: number;
  availableOptions: string[];
  analysisFeatureEnabled: boolean;
  globalRecommendationsEnabled: boolean;
  inactivityTimeoutMin: number;
}

export interface PublicBranding {
  appName: string;
  appLogoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  themeMode: ThemeMode;
}

export interface UserActivityRecord {
  id: number;
  userId: number;
  username?: string;
  activityType: string;
  timestamp: string;
}

export interface PasswordResetRequest {
  id: number;
  identifier: string;
  status: 'pending' | 'resolved';
  createdAt: string;
}

export interface DailyTrendPoint {
  date: string;
  analyses: number;
  activeUsers: number;
}

export interface AdminAnalytics {
  totalUsers: number;
  activeUsers: number;
  expiredAccounts: number;
  blockedAccounts: number;
  dailyActiveUsers: number;
  totalAnalyses: number;
  currentRound: GlobalRecommendationRound | null;
  optionFrequencies: Array<{ option: string; count: number; percentage: number }>;
  dailyTrend: DailyTrendPoint[];
}

export interface SetupStatus {
  adminConfigured: boolean;
  usingEnvAdmin: boolean;
  hasSession?: boolean;
  branding: PublicBranding;
}
