import type {
  AdminAnalytics,
  AnalysisRecord,
  AppSettings,
  GlobalRecommendationRound,
  MembershipPlan,
  PasswordResetRequest,
  PublicUser,
  SetupStatus,
  UserActivityRecord,
} from '../types.ts';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CrazyTimeAI');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof data.error === 'string' ? data.error : 'Request failed. Please try again.';
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export const api = {
  getSetupStatus: () => request<SetupStatus>('/api/auth/setup-status'),

  bootstrapAdmin: (payload: { username: string; email: string; password: string }) =>
    request<{
      token: string;
      expiresAt: string;
      user: PublicUser;
      settings: AppSettings;
      currentRound: GlobalRecommendationRound;
    }>('/api/auth/bootstrap-admin', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { identifier: string; password: string; rememberMe: boolean }) =>
    request<{
      token: string;
      expiresAt: string;
      user: PublicUser;
      settings: AppSettings;
      currentRound: GlobalRecommendationRound;
    }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  adminLogin: (payload: { identifier: string; password: string; rememberMe: boolean }) =>
    request<{
      token: string;
      expiresAt: string;
      user: PublicUser;
      settings: AppSettings;
      currentRound: GlobalRecommendationRound;
    }>('/api/auth/admin-login', { method: 'POST', body: JSON.stringify(payload) }),

  forgotPassword: (identifier: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () =>
    request<{
      user: PublicUser;
      settings: AppSettings;
      history: AnalysisRecord[];
      currentRound: GlobalRecommendationRound | null;
    }>('/api/auth/me'),

  ping: () => request<{ ok: boolean }>('/api/auth/ping', { method: 'POST' }),

  getDashboard: () =>
    request<{
      user: PublicUser;
      settings: AppSettings;
      history: AnalysisRecord[];
      currentRound: GlobalRecommendationRound | null;
    }>('/api/dashboard'),

  getCurrentRecommendation: () =>
    request<{ enabled: boolean; round: GlobalRecommendationRound | null }>(
      '/api/recommendations/current',
    ),

  generateAnalysis: () =>
    request<{
      analysis: AnalysisRecord;
      currentRound: GlobalRecommendationRound;
      user: PublicUser;
      history: AnalysisRecord[];
    }>('/api/analyses/generate', { method: 'POST' }),

  adminOverview: (params?: { search?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      analytics: AdminAnalytics;
      users: PublicUser[];
      plans: MembershipPlan[];
      rounds: GlobalRecommendationRound[];
      analyses: AnalysisRecord[];
      settings: AppSettings;
      activities: UserActivityRecord[];
      resetRequests: PasswordResetRequest[];
    }>(`/api/admin/overview${suffix}`);
  },

  adminGenerateGlobalRound: (payload?: { options?: string[]; scores?: number[] }) =>
    request<{ round: GlobalRecommendationRound; rounds: GlobalRecommendationRound[] }>(
      '/api/admin/recommendations/generate',
      {
        method: 'POST',
        body: payload ? JSON.stringify(payload) : undefined,
      },
    ),

  adminCreateUser: (payload: {
    username: string;
    email: string;
    password: string;
    accountStatus: 'active' | 'blocked' | 'inactive';
    membershipType: string;
    membershipExpiry: string;
    dailyAnalysisLimit: number;
  }) =>
    request<{ user: PublicUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateUser: (
    id: number,
    payload: {
      username?: string;
      email?: string;
      password?: string;
      accountStatus?: 'active' | 'blocked' | 'inactive' | 'expired';
      membershipType?: string;
      membershipExpiry?: string;
      dailyAnalysisLimit?: number;
    },
  ) =>
    request<{ user: PublicUser }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeleteUser: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}`, { method: 'DELETE' }),

  adminGetUserAnalyses: (id: number) =>
    request<{ analyses: AnalysisRecord[] }>(`/api/admin/users/${id}/analyses`),

  adminCreatePlan: (payload: {
    planName: string;
    dailyLimit: number;
    durationDays: number;
    status: 'active' | 'inactive';
  }) =>
    request<{ plan: MembershipPlan; plans: MembershipPlan[] }>('/api/admin/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdatePlan: (
    id: number,
    payload: {
      planName?: string;
      dailyLimit?: number;
      durationDays?: number;
      status?: 'active' | 'inactive';
    },
  ) =>
    request<{ plan: MembershipPlan; plans: MembershipPlan[] }>(`/api/admin/plans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeletePlan: (id: number) =>
    request<{ ok: boolean; plans: MembershipPlan[] }>(`/api/admin/plans/${id}`, {
      method: 'DELETE',
    }),

  adminUpdateSettings: (payload: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminResolveResetRequest: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/reset-requests/${id}/resolve`, { method: 'POST' }),

  downloadBackup: async () => {
    const headers = new Headers();
    headers.set('X-Requested-With', 'CrazyTimeAI');
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const response = await fetch('/api/admin/backup', {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    if (!response.ok) {
      throw new ApiError('Failed to download SQLite database backup.', response.status);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crazytime-backup-${new Date().toISOString().slice(0, 10)}.db`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
