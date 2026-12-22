import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Users,
  BarChart3,
  Sliders,
  KeyRound,
  ArrowLeft,
  LogOut,
  Plus,
  Trash2,
  Ban,
  CheckCircle2,
  History,
  X,
  Edit3,
  RefreshCw,
  Globe2,
  CreditCard,
  Download,
  Search,
  CalendarPlus,
  Zap,
  Clock,
  Crown,
  Star,
  UserCheck,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import {
  ALL_BETTING_OPTIONS,
  BETTING_OPTION_META,
  type AdminAnalytics,
  type AnalysisRecord,
  type AppSettings,
  type GlobalRecommendationRound,
  type MembershipPlan,
  type PasswordResetRequest,
  type PublicUser,
  type ThemeMode,
  type UserActivityRecord,
} from '../types.ts';
import {
  computeIllustrativeStake,
  formatCountdown,
  isUnlimitedLimit,
} from '../utils/simulation.ts';
import { MatrixBackground } from './MatrixBackground.tsx';

const BRAND_EMBLEM_URL = '/src/assets/images/carnival_brand_emblem_1797922623339.jpg';

const COLOR_RIBBON =
  'linear-gradient(90deg, #FFD12E 0%, #168BEA 16%, #8737D5 32%, #E83E91 48%, #0879D9 64%, #24B849 82%, #E52336 100%)';

type AdminTab = 'analytics' | 'users' | 'plans' | 'global' | 'settings' | 'resets';

interface AdminDashboardProps {
  currentUser: PublicUser;
  onBackToDashboard: () => void;
  onSettingsUpdated: (settings: AppSettings) => void;
  onRoundUpdated: (round: GlobalRecommendationRound) => void;
  onLogout: () => void;
}

function defaultExpiryDate(daysAhead = 30): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function planAccentGradient(planName: string, idx: number): { gradient: string; color: string } {
  const upper = planName.toUpperCase();
  if (upper.includes('VIP')) {
    return { gradient: 'linear-gradient(90deg, #FFE066 0%, #FFC83D 55%, #E5A000 100%)', color: '#FFC83D' };
  }
  if (upper.includes('PREMIUM') || upper.includes('PRO')) {
    return { gradient: 'linear-gradient(90deg, #FF64B0 0%, #E83E91 55%, #B51D69 100%)', color: '#E83E91' };
  }
  if (upper.includes('FREE') || upper.includes('BASIC')) {
    return { gradient: 'linear-gradient(90deg, #3FA7FF 0%, #168BEA 55%, #0879D9 100%)', color: '#168BEA' };
  }
  const palette = [
    { gradient: 'linear-gradient(90deg, #A95DF2 0%, #8737D5 100%)', color: '#8737D5' },
    { gradient: 'linear-gradient(90deg, #3FDA66 0%, #24B849 100%)', color: '#24B849' },
    { gradient: 'linear-gradient(90deg, #FF4B5C 0%, #E52336 100%)', color: '#E52336' },
  ];
  return palette[idx % palette.length];
}

const INPUT_CLASS =
  'w-full rounded-xl border border-[#FFC83D]/25 bg-[#10152B] px-3.5 py-2 text-sm text-white placeholder-[#C3CBE0]/45 outline-none transition-colors focus:border-[#FFC83D]';

const SELECT_CLASS =
  'w-full rounded-xl border border-[#FFC83D]/25 bg-[#10152B] px-3.5 py-2 text-sm text-white outline-none transition-colors focus:border-[#FFC83D]';

export function AdminDashboard({
  currentUser,
  onBackToDashboard,
  onSettingsUpdated,
  onRoundUpdated,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [rounds, setRounds] = useState<GlobalRecommendationRound[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [activities, setActivities] = useState<UserActivityRecord[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<AppSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [generatingRound, setGeneratingRound] = useState(false);
  const [publishingCustom, setPublishingCustom] = useState(false);
  const [customOptions, setCustomOptions] = useState<[string, string, string]>([
    'CRAZY TIME',
    'CASH HUNT',
    '2',
  ]);
  const [customScores, setCustomScores] = useState<[number, number, number]>([78, 64, 52]);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  // User search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPlan, setNewPlan] = useState('FREE');
  const [newExpiry, setNewExpiry] = useState(defaultExpiryDate(30));
  const [newLimit, setNewLimit] = useState(3);
  const [newUnlimited, setNewUnlimited] = useState(false);
  const [newStatus, setNewStatus] = useState<'active' | 'inactive' | 'blocked'>('active');

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editPlan, setEditPlan] = useState('FREE');
  const [editExpiry, setEditExpiry] = useState('');
  const [editLimit, setEditLimit] = useState(3);
  const [editUnlimited, setEditUnlimited] = useState(false);
  const [editStatus, setEditStatus] = useState<'active' | 'inactive' | 'blocked' | 'expired'>('active');

  // User history modal
  const [historyTarget, setHistoryTarget] = useState<PublicUser | null>(null);
  const [historyRows, setHistoryRows] = useState<AnalysisRecord[]>([]);

  // Plan modal state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [planLimit, setPlanLimit] = useState(10);
  const [planUnlimited, setPlanUnlimited] = useState(false);
  const [planDuration, setPlanDuration] = useState(30);
  const [planStatus, setPlanStatus] = useState<'active' | 'inactive'>('active');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadOverview = useCallback(async (search = '', status = 'all') => {
    setLoading(true);
    try {
      const data = await api.adminOverview({
        search: search || undefined,
        status: status !== 'all' ? status : undefined,
      });
      setAnalytics(data.analytics);
      setUsers(data.users);
      setPlans(data.plans);
      setRounds(data.rounds);
      setAnalyses(data.analyses);
      setActivities(data.activities);
      setResetRequests(data.resetRequests);
      setSettingsDraft((prev) => prev ?? data.settings);
      onSettingsUpdated(data.settings);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load administrator overview.',
      });
    } finally {
      setLoading(false);
    }
  }, [onSettingsUpdated]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const refreshAll = async () => {
    const data = await api.adminOverview({
      search: searchQuery || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
    });
    setAnalytics(data.analytics);
    setUsers(data.users);
    setPlans(data.plans);
    setRounds(data.rounds);
    setAnalyses(data.analyses);
    setActivities(data.activities);
    setResetRequests(data.resetRequests);
    setSettingsDraft(data.settings);
    onSettingsUpdated(data.settings);
  };

  const showSuccess = (text: string) => setFeedback({ type: 'success', text });
  const showError = (text: string) => setFeedback({ type: 'error', text });

  const applyPlanToCreateForm = (name: string) => {
    setNewPlan(name);
    const match = plans.find((p) => p.planName.toUpperCase() === name.toUpperCase());
    if (match) {
      if (isUnlimitedLimit(match.dailyLimit)) {
        setNewUnlimited(true);
        setNewLimit(-1);
      } else {
        setNewUnlimited(false);
        setNewLimit(match.dailyLimit);
      }
      setNewExpiry(defaultExpiryDate(match.durationDays));
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.adminCreateUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        password: newPassword,
        membershipType: newPlan,
        membershipExpiry: new Date(`${newExpiry}T23:59:59.000Z`).toISOString(),
        dailyAnalysisLimit: newUnlimited ? -1 : Math.max(0, Number(newLimit)),
        accountStatus: newStatus,
      });
      setCreateOpen(false);
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      showSuccess('Approved user account created and saved to SQLite.');
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to create user.');
    }
  };

  const openEditUser = (u: PublicUser) => {
    setEditingUser(u);
    setEditUsername(u.username);
    setEditEmail(u.email);
    setEditPassword('');
    setEditPlan(u.membershipType);
    setEditExpiry(u.membershipExpiry.slice(0, 10));
    const unlim = isUnlimitedLimit(u.dailyAnalysisLimit);
    setEditUnlimited(unlim);
    setEditLimit(unlim ? 20 : u.dailyAnalysisLimit);
    setEditStatus(u.accountStatus);
  };

  const handleEditUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const payload: Parameters<typeof api.adminUpdateUser>[1] = {
        username: editUsername.trim(),
        email: editEmail.trim(),
        membershipType: editPlan,
        membershipExpiry: new Date(`${editExpiry}T23:59:59.000Z`).toISOString(),
        dailyAnalysisLimit: editUnlimited ? -1 : Math.max(0, Number(editLimit)),
        accountStatus: editStatus,
      };
      if (editPassword.trim()) payload.password = editPassword.trim();
      await api.adminUpdateUser(editingUser.id, payload);
      setEditingUser(null);
      showSuccess(`Updated account for ${editUsername.trim()}.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to update user.');
    }
  };

  const handleExtendUser = async (u: PublicUser, days: number) => {
    try {
      const currentExpiry = new Date(u.membershipExpiry).getTime();
      const base = Number.isNaN(currentExpiry) || currentExpiry < Date.now() ? Date.now() : currentExpiry;
      const nextIso = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();
      await api.adminUpdateUser(u.id, { membershipExpiry: nextIso, accountStatus: 'active' });
      showSuccess(`Extended ${u.username}'s membership by ${days} days.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to extend membership.');
    }
  };

  const handleQuickStatus = async (u: PublicUser, status: 'active' | 'blocked' | 'inactive') => {
    try {
      await api.adminUpdateUser(u.id, { accountStatus: status });
      showSuccess(`${u.username} status updated to ${status}.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to update user status.');
    }
  };

  const handleDeleteUser = async (u: PublicUser) => {
    try {
      await api.adminDeleteUser(u.id);
      showSuccess(`Deleted user ${u.username}.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to delete user.');
    }
  };

  const handleViewUserHistory = async (u: PublicUser) => {
    setHistoryTarget(u);
    setHistoryRows([]);
    try {
      const res = await api.adminGetUserAnalyses(u.id);
      setHistoryRows(res.analyses);
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to fetch user history.');
    }
  };

  // Membership Plan handlers
  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanName('');
    setPlanLimit(10);
    setPlanUnlimited(false);
    setPlanDuration(30);
    setPlanStatus('active');
    setPlanModalOpen(true);
  };

  const openEditPlan = (p: MembershipPlan) => {
    setEditingPlan(p);
    setPlanName(p.planName);
    const unlim = isUnlimitedLimit(p.dailyLimit);
    setPlanUnlimited(unlim);
    setPlanLimit(unlim ? 20 : p.dailyLimit);
    setPlanDuration(p.durationDays);
    setPlanStatus(p.status);
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        planName: planName.trim().toUpperCase(),
        dailyLimit: planUnlimited ? -1 : Math.max(0, Number(planLimit)),
        durationDays: Math.max(1, Number(planDuration)),
        status: planStatus,
      };
      if (editingPlan) {
        await api.adminUpdatePlan(editingPlan.id, payload);
        showSuccess(`Updated membership plan ${payload.planName}.`);
      } else {
        await api.adminCreatePlan(payload);
        showSuccess(`Created membership plan ${payload.planName}.`);
      }
      setPlanModalOpen(false);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to save membership plan.');
    }
  };

  const handleDeletePlan = async (p: MembershipPlan) => {
    try {
      await api.adminDeletePlan(p.id);
      showSuccess(`Removed membership plan ${p.planName}.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to delete plan.');
    }
  };

  // Global Recommendations manual trigger
  const handleManualGenerateRound = async () => {
    setGeneratingRound(true);
    try {
      const res = await api.adminGenerateGlobalRound();
      onRoundUpdated(res.round);
      showSuccess(`Published global round ${res.round.roundId} to all connected users.`);
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to generate global round.');
    } finally {
      setGeneratingRound(false);
    }
  };

  const handlePublishCustomRound = async (e: FormEvent) => {
    e.preventDefault();
    if (new Set(customOptions).size !== 3) {
      showError('Please select 3 distinct betting options before publishing.');
      return;
    }
    const clampedScores = customScores.map((s) =>
      Math.max(1, Math.min(99, Math.round(Number(s) || 50))),
    );
    setPublishingCustom(true);
    try {
      const res = await api.adminGenerateGlobalRound({
        options: [...customOptions],
        scores: clampedScores,
      });
      onRoundUpdated(res.round);
      showSuccess(
        `Published chosen round ${res.round.roundId} (${res.round.generatedOptions.join(' · ')}) to all connected users.`,
      );
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to publish custom round.');
    } finally {
      setPublishingCustom(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      const res = await api.adminUpdateSettings(settingsDraft);
      setSettingsDraft(res.settings);
      onSettingsUpdated(res.settings);
      showSuccess('Application settings saved to SQLite and applied immediately.');
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleOption = (opt: string) => {
    if (!settingsDraft) return;
    const exists = settingsDraft.availableOptions.includes(opt);
    const next = exists
      ? settingsDraft.availableOptions.filter((o) => o !== opt)
      : [...settingsDraft.availableOptions, opt];
    if (next.length < 3) {
      showError('At least 3 betting options must remain enabled.');
      return;
    }
    setSettingsDraft({ ...settingsDraft, availableOptions: next });
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      await api.downloadBackup();
      showSuccess('SQLite database backup downloaded successfully.');
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Backup download failed.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleResolveReset = async (id: number) => {
    try {
      await api.adminResolveResetRequest(id);
      showSuccess('Password reset request marked resolved.');
      await refreshAll();
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Failed to resolve request.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesStatus = statusFilter === 'all' || u.accountStatus === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.membershipType.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const premiumMembersCount = users.filter(
    (u) => u.membershipType.toUpperCase() === 'PREMIUM',
  ).length;
  const vipMembersCount = users.filter(
    (u) => u.membershipType.toUpperCase() === 'VIP',
  ).length;
  const totalRoundsCount = rounds.length;

  const pendingResets = resetRequests.filter((r) => r.status === 'pending').length;
  const activeRound = rounds.find((r) => r.status === 'active') ?? analytics?.currentRound ?? null;

  const maxTrendValue = Math.max(
    1,
    ...(analytics?.dailyTrend.map((d) => Math.max(d.analyses, d.activeUsers)) ?? [1]),
  );

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof Users; accent: string }> = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3, accent: '#FFC83D' },
    { id: 'users', label: 'Users & Access', icon: Users, accent: '#168BEA' },
    { id: 'plans', label: 'Membership Plans', icon: CreditCard, accent: '#E83E91' },
    { id: 'global', label: 'Global Rounds', icon: Globe2, accent: '#24B849' },
    { id: 'settings', label: 'App Settings', icon: Sliders, accent: '#8737D5' },
    {
      id: 'resets',
      label: `Reset Requests${pendingResets > 0 ? ` (${pendingResets})` : ''}`,
      icon: KeyRound,
      accent: '#E52336',
    },
  ];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#10152B] text-white">
      <MatrixBackground intensity="subtle" />

      {/* Top Colour Ribbon */}
      <div className="relative z-40 h-1 w-full" style={{ background: COLOR_RIBBON }} />

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#FFC83D]/30 bg-[#192444]/95 shadow-[0_6px_24px_rgba(6,10,26,0.5)]">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border-2 border-[#FFC83D] bg-[#202D4D] shadow-[0_0_16px_rgba(255,200,61,0.28)]">
              <img
                src={BRAND_EMBLEM_URL}
                alt="Crazy Time AI Terminal Crest"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <span className="block truncate font-display text-sm font-extrabold tracking-wide text-white sm:text-base">
                {settingsDraft?.appName || 'CRAZY TIME AI TERMINAL'}
              </span>
              <span className="block truncate font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FFC83D]">
                Super Admin Studio
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="btn-secondary px-3 py-2 text-xs whitespace-nowrap sm:px-3.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">User Terminal</span>
              <span className="sm:hidden">Terminal</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="btn-danger px-3 py-2 text-xs whitespace-nowrap sm:px-3.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8 lg:py-8">
        {/* Sidebar Navigation */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="show-panel gold-frame rounded-2xl p-3">
            <div className="mb-3 hidden items-center gap-3 border-b border-[#FFC83D]/20 px-2 pb-3 lg:flex">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFE066] to-[#E5A000] text-[#10152B] shadow">
                <Crown className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-white">{currentUser.username}</p>
                <p className="truncate text-[11px] font-medium text-[#FFC83D]">Super Admin Account</p>
              </div>
            </div>
            <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setFeedback(null);
                    }}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? 'border border-[#FFC83D]/65 bg-gradient-to-r from-[#8737D5] to-[#6B21A8] text-white shadow-[0_6px_18px_rgba(135,55,213,0.4)]'
                        : 'border border-transparent text-[#C3CBE0] hover:border-[#FFC83D]/25 hover:bg-[#202D4D] hover:text-white'
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: active ? 'rgba(255,200,61,0.2)' : `${item.accent}26`,
                        color: active ? '#FFC83D' : item.accent,
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-6">
          {feedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
                feedback.type === 'success'
                  ? 'border-[#24B849]/60 bg-[#24B849]/18 text-[#C8FFD5]'
                  : 'border-[#E52336]/60 bg-[#E52336]/18 text-[#FFD0D5]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss notification"
                className="cursor-pointer opacity-80 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="show-panel h-28 animate-pulse rounded-2xl" />
              ))}
            </div>
          ) : (
            <>
              {/* ANALYTICS TAB */}
              {tab === 'analytics' && analytics && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                        Dashboard Analytics
                      </h1>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">
                        Live overview of users, plans, and synchronized global rounds
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleManualGenerateRound()}
                        disabled={generatingRound}
                        className="btn-primary px-4 py-2 text-xs whitespace-nowrap"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        {generatingRound ? 'Publishing...' : 'New Global Round'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void refreshAll()}
                        className="btn-secondary px-3.5 py-2 text-xs whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh
                      </button>
                    </div>
                  </div>

                  {/* Active Round Banner */}
                  {activeRound && (
                    <div className="show-card-elevated gold-frame rounded-2xl p-5">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFC83D]">
                            Active Global Round · {activeRound.roundId}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {activeRound.recommendations.map((rec) => {
                              const meta = BETTING_OPTION_META[rec.option];
                              const textColor = meta?.darkText ? '#10152B' : '#FFFFFF';
                              return (
                                <span
                                  key={rec.rank}
                                  className="glossy-sheen inline-flex items-center gap-2 rounded-xl border border-[#FFC83D]/60 px-3 py-1.5 font-display text-xs font-extrabold shadow"
                                  style={{
                                    background: meta?.gradient ?? 'linear-gradient(145deg, #202D4D, #192444)',
                                    color: textColor,
                                  }}
                                >
                                  <span>{rec.displayOption}</span>
                                  <span className="rounded-md bg-black/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                                    {rec.simulatedScore}%
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-5 rounded-xl border border-[#FFC83D]/25 bg-[#10152B]/70 px-4 py-2.5 text-xs">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#C3CBE0]">Viewers</p>
                            <p className="font-mono text-lg font-extrabold text-white tabular-nums">
                              {activeRound.viewerCount}
                            </p>
                          </div>
                          <div className="h-7 w-px bg-white/15" />
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#C3CBE0]">Next Refresh</p>
                            <p className="font-mono text-lg font-extrabold text-[#FFD12E] tabular-nums">
                              {formatCountdown(activeRound.expiresAt, nowMs)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 6 Colourful Glossy KPI Cards */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {/* Total Users - Blue */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#7DD3FC]/45 p-5 shadow-[0_12px_28px_rgba(22,139,234,0.28)]"
                      style={{ background: 'linear-gradient(145deg, #3FA7FF 0%, #168BEA 55%, #0D62B0 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                            Total Users
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                            {analytics.totalUsers}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-white/80">
                            {analytics.dailyActiveUsers} active today
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                          <Users className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* Active Users - Green */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#86EFAC]/45 p-5 shadow-[0_12px_28px_rgba(36,184,73,0.28)]"
                      style={{ background: 'linear-gradient(145deg, #3FDA66 0%, #24B849 55%, #168231 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                            Active Users
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                            {analytics.activeUsers}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-white/80">
                            {analytics.expiredAccounts} expired accounts
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                          <UserCheck className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* Blocked Users - Red */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#FCA5A5]/45 p-5 shadow-[0_12px_28px_rgba(229,35,54,0.28)]"
                      style={{ background: 'linear-gradient(145deg, #FF4B5C 0%, #E52336 55%, #A3101F 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                            Blocked Users
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                            {analytics.blockedAccounts}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-white/80">
                            Immediate access revoked
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                          <ShieldAlert className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* Premium Members - Pink */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#F9A8D4]/45 p-5 shadow-[0_12px_28px_rgba(232,62,145,0.28)]"
                      style={{ background: 'linear-gradient(145deg, #FF64B0 0%, #E83E91 55%, #B51D69 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                            Premium Members
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                            {premiumMembersCount}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-white/80">
                            Assigned to PREMIUM tier
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                          <Star className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* VIP Members - Gold (Dark navy text for high contrast) */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#FFF0A8]/80 p-5 shadow-[0_12px_28px_rgba(255,200,61,0.3)]"
                      style={{ background: 'linear-gradient(145deg, #FFE162 0%, #FFD12E 52%, #E5A000 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wider text-[#3A2B00]">
                            VIP Members
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-[#10152B] tabular-nums">
                            {vipMembersCount}
                          </p>
                          <p className="mt-1 text-[11px] font-semibold text-[#3A2B00]">
                            Assigned to VIP tier
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#10152B]/15 text-[#10152B]">
                          <Crown className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* Total Analysis Rounds - Purple */}
                    <div
                      className="glossy-sheen rounded-2xl border border-[#D8B4FE]/45 p-5 shadow-[0_12px_28px_rgba(135,55,213,0.3)]"
                      style={{ background: 'linear-gradient(145deg, #A95DF2 0%, #8737D5 55%, #5C1CA1 100%)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                            Total Analysis Rounds
                          </p>
                          <p className="mt-2 font-display text-4xl font-extrabold text-white tabular-nums">
                            {totalRoundsCount}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-white/80">
                            {analytics.totalAnalyses} total member runs
                          </p>
                        </div>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                          <Layers className="h-5 w-5" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 7-Day Activity Bar Chart */}
                  <div className="show-panel rounded-2xl p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-bold text-white">7-Day Usage Activity</h2>
                        <p className="text-xs text-[#C3CBE0]">
                          Analyses generated vs. daily active users
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-semibold text-[#C3CBE0]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-3 w-3 rounded bg-[#FFC83D]" />
                          Analyses
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-3 w-3 rounded bg-[#168BEA]" />
                          Active Users
                        </span>
                      </div>
                    </div>
                    <div className="grid h-48 grid-cols-7 items-end gap-2 rounded-xl border border-white/8 bg-[#10152B]/65 px-3 pb-3 pt-6 sm:gap-4 sm:px-5">
                      {analytics.dailyTrend.map((day) => (
                        <div key={day.date} className="flex h-full flex-col items-center justify-end gap-2">
                          <div className="flex h-full w-full items-end justify-center gap-1.5">
                            <div
                              title={`${day.analyses} analyses`}
                              className="w-3 rounded-t-md bg-gradient-to-t from-[#E5A000] to-[#FFE162] shadow-[0_0_10px_rgba(255,200,61,0.3)] transition-all sm:w-5"
                              style={{ height: `${Math.max(6, Math.round((day.analyses / maxTrendValue) * 100))}%` }}
                            />
                            <div
                              title={`${day.activeUsers} active users`}
                              className="w-3 rounded-t-md bg-gradient-to-t from-[#0879D9] to-[#3FA7FF] shadow-[0_0_10px_rgba(22,139,234,0.3)] transition-all sm:w-5"
                              style={{ height: `${Math.max(6, Math.round((day.activeUsers / maxTrendValue) * 100))}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] font-semibold text-[#C3CBE0]">
                            {day.date}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Option Frequencies & Recent Activity */}
                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    <div className="show-panel rounded-2xl p-6 xl:col-span-7">
                      <h2 className="font-display text-lg font-bold text-white">
                        Most Frequently Generated Options
                      </h2>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">
                        Observed distribution across synchronized global rounds
                      </p>
                      <div className="mt-5 space-y-3.5">
                        {analytics.optionFrequencies.map((item) => {
                          const meta = BETTING_OPTION_META[item.option];
                          const barGradient =
                            meta?.gradient ?? 'linear-gradient(90deg, #FFC83D 0%, #E83E91 100%)';
                          const dotColor = meta?.hex ?? '#FFC83D';
                          return (
                            <div key={item.option} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="inline-flex items-center gap-2 font-bold text-white">
                                  <span
                                    className="inline-block h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: dotColor }}
                                  />
                                  {meta?.displayName ?? item.option}
                                </span>
                                <span className="font-mono text-[#C3CBE0] tabular-nums">
                                  {item.count} {item.count === 1 ? 'pick' : 'picks'} · {item.percentage}%
                                </span>
                              </div>
                              <div className="h-3 w-full overflow-hidden rounded-full bg-[#10152B] ring-1 ring-white/8">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.max(4, Math.min(100, item.percentage * 2.5))}%`,
                                    background: barGradient,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="show-panel rounded-2xl p-6 xl:col-span-5">
                      <h2 className="font-display text-lg font-bold text-white">Recent Activity</h2>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">Latest account and system events</p>
                      <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                        {activities.length === 0 ? (
                          <p className="py-6 text-center text-xs text-[#C3CBE0]/70">
                            No activity recorded yet.
                          </p>
                        ) : (
                          activities.slice(0, 18).map((act) => (
                            <div
                              key={act.id}
                              className="flex items-start justify-between gap-3 rounded-xl border border-white/8 bg-[#10152B]/65 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-white">{act.activityType}</p>
                                <p className="text-[11px] font-medium text-[#FFC83D]">{act.username}</p>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] text-[#C3CBE0] tabular-nums">
                                {formatDateTime(act.timestamp)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* USERS & ACCESS TAB */}
              {tab === 'users' && (
                <div className="space-y-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                        Users &amp; Access Control
                      </h1>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">
                        Create approved accounts, assign plans, extend memberships, or revoke access immediately.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        applyPlanToCreateForm(plans[0]?.planName ?? 'FREE');
                        setCreateOpen(true);
                      }}
                      className="btn-primary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Create User
                    </button>
                  </div>

                  {/* Search & Filter */}
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FFC83D]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search username, email, or plan..."
                        aria-label="Search users"
                        className="w-full rounded-xl border border-[#FFC83D]/25 bg-[#192444] py-2.5 pl-10 pr-3 text-xs text-white placeholder-[#C3CBE0]/60 outline-none focus:border-[#FFC83D]"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter by status"
                      className="rounded-xl border border-[#FFC83D]/25 bg-[#192444] px-3.5 py-2.5 text-xs font-semibold text-white outline-none focus:border-[#FFC83D]"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="blocked">Blocked</option>
                      <option value="inactive">Inactive</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>

                  <div className="show-panel overflow-hidden rounded-2xl">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[940px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#FFC83D]/25 bg-[#192444] text-[11px] uppercase tracking-wider text-[#FFC83D]">
                            <th className="px-4 py-3.5 font-bold">User</th>
                            <th className="px-4 py-3.5 font-bold">Plan</th>
                            <th className="px-4 py-3.5 font-bold">Status</th>
                            <th className="px-4 py-3.5 font-bold">Registered / Last Login</th>
                            <th className="px-4 py-3.5 font-bold">Expiry</th>
                            <th className="px-4 py-3.5 font-bold">Daily Quota</th>
                            <th className="px-4 py-3.5 font-bold">Runs</th>
                            <th className="px-4 py-3.5 text-right font-bold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {filteredUsers.map((u) => {
                            const isSuper = u.role === 'super_admin';
                            const isUnlim = isSuper || isUnlimitedLimit(u.dailyAnalysisLimit);
                            const upperPlan = u.membershipType.toUpperCase();
                            const planColor = isSuper
                              ? '#C084FC'
                              : upperPlan === 'VIP'
                              ? '#FFD12E'
                              : upperPlan === 'PREMIUM'
                              ? '#FF64B0'
                              : '#58B4FF';
                            const statusColor =
                              u.accountStatus === 'active'
                                ? '#3FDA66'
                                : u.accountStatus === 'blocked'
                                ? '#FF5E6C'
                                : u.accountStatus === 'expired'
                                ? '#FFD12E'
                                : '#C3CBE0';
                            return (
                              <tr key={u.id} className="transition-colors hover:bg-[#202D4D]/70">
                                <td className="px-4 py-3.5">
                                  <p className="font-bold text-white">{u.username}</p>
                                  <p className="text-[11px] text-[#C3CBE0]">{u.email}</p>
                                </td>
                                <td className="px-4 py-3.5 font-display font-bold" style={{ color: planColor }}>
                                  {isSuper ? 'Super Admin' : u.membershipType}
                                </td>
                                <td className="px-4 py-3.5 font-bold capitalize" style={{ color: statusColor }}>
                                  {u.accountStatus}
                                </td>
                                <td className="px-4 py-3.5 text-[11px] text-[#C3CBE0] tabular-nums">
                                  <p>Reg: {formatDate(u.createdAt)}</p>
                                  <p>Seen: {formatDateTime(u.lastLoginAt)}</p>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-white tabular-nums">
                                  {isSuper ? 'Never' : formatDate(u.membershipExpiry)}
                                </td>
                                <td className="px-4 py-3.5 font-mono text-white tabular-nums">
                                  {isUnlim ? 'Unlimited' : `${u.analysesToday} / ${u.dailyAnalysisLimit}`}
                                </td>
                                <td className="px-4 py-3.5 font-mono font-semibold text-[#FFC83D] tabular-nums">
                                  {u.totalAnalyses}
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleViewUserHistory(u)}
                                      aria-label={`View history for ${u.username}`}
                                      title="View analysis history"
                                      className="rounded-lg p-1.5 text-[#C3CBE0] hover:bg-[#8737D5]/30 hover:text-white cursor-pointer"
                                    >
                                      <History className="h-3.5 w-3.5" />
                                    </button>
                                    {!isSuper && (
                                      <button
                                        type="button"
                                        onClick={() => void handleExtendUser(u, 30)}
                                        aria-label={`Extend ${u.username} by 30 days`}
                                        title="Extend membership +30 days"
                                        className="rounded-lg p-1.5 text-[#C3CBE0] hover:bg-[#24B849]/25 hover:text-[#3FDA66] cursor-pointer"
                                      >
                                        <CalendarPlus className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openEditUser(u)}
                                      aria-label={`Edit ${u.username}`}
                                      title="Edit user / reset password"
                                      className="rounded-lg p-1.5 text-[#C3CBE0] hover:bg-[#168BEA]/30 hover:text-[#58B4FF] cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    {!isSuper && (
                                      <>
                                        {u.accountStatus === 'blocked' ? (
                                          <button
                                            type="button"
                                            onClick={() => void handleQuickStatus(u, 'active')}
                                            aria-label={`Unblock ${u.username}`}
                                            title="Unblock / Activate"
                                            className="rounded-lg p-1.5 text-[#3FDA66] hover:bg-[#24B849]/25 cursor-pointer"
                                          >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => void handleQuickStatus(u, 'blocked')}
                                            aria-label={`Block ${u.username}`}
                                            title="Block / Revoke Access"
                                            className="rounded-lg p-1.5 text-[#FFD12E] hover:bg-[#FFD12E]/20 cursor-pointer"
                                          >
                                            <Ban className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteUser(u)}
                                          aria-label={`Delete ${u.username}`}
                                          title="Delete user"
                                          className="rounded-lg p-1.5 text-[#C3CBE0] hover:bg-[#E52336]/25 hover:text-[#FF6B78] cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {filteredUsers.length === 0 && (
                            <tr>
                              <td colSpan={8} className="px-4 py-10 text-center text-[#C3CBE0]/75">
                                No users match the current search or filter.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* MEMBERSHIP PLANS TAB */}
              {tab === 'plans' && (
                <div className="space-y-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                        Membership Plans
                      </h1>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">
                        Manage daily analysis limits and durations. Updating a plan automatically updates all assigned members.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreatePlan}
                      className="btn-primary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Create Plan
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    {plans.map((p, idx) => {
                      const accent = planAccentGradient(p.planName, idx);
                      return (
                        <div
                          key={p.id}
                          className="show-card-elevated flex flex-col justify-between overflow-hidden rounded-2xl"
                        >
                          <div className="h-2 w-full" style={{ background: accent.gradient }} />
                          <div className="flex flex-1 flex-col justify-between p-6">
                            <div>
                              <div className="flex items-center justify-between text-xs">
                                <span
                                  className="font-display text-sm font-extrabold tracking-wide"
                                  style={{ color: accent.color }}
                                >
                                  {p.planName}
                                </span>
                                <span
                                  className="font-bold capitalize"
                                  style={{ color: p.status === 'active' ? '#3FDA66' : '#C3CBE0' }}
                                >
                                  {p.status}
                                </span>
                              </div>
                              <p className="mt-4 font-display text-4xl font-extrabold text-white tabular-nums">
                                {isUnlimitedLimit(p.dailyLimit) ? 'Unlimited' : p.dailyLimit}
                              </p>
                              <p className="mt-1 text-xs text-[#C3CBE0]">
                                {isUnlimitedLimit(p.dailyLimit)
                                  ? 'Analyses per day (no cap)'
                                  : 'Analyses per day'}
                              </p>
                              <p className="mt-3 text-xs text-[#C3CBE0]">
                                Default duration:{' '}
                                <span className="font-bold text-white tabular-nums">{p.durationDays} days</span>
                              </p>
                            </div>
                            <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4">
                              <button
                                type="button"
                                onClick={() => openEditPlan(p)}
                                className="btn-secondary flex-1 px-3 py-2 text-xs"
                              >
                                Edit Plan
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeletePlan(p)}
                                aria-label={`Delete plan ${p.planName}`}
                                className="btn-danger p-2"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* GLOBAL RECOMMENDATION ROUNDS TAB */}
              {tab === 'global' && (
                <div className="space-y-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                        Global Recommendation Management
                      </h1>
                      <p className="mt-0.5 text-xs text-[#C3CBE0]">
                        Every authorized user sees the exact same active round in real time via Server-Sent Events.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleManualGenerateRound()}
                      disabled={generatingRound}
                      className="btn-primary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <Zap className="h-4 w-4" />
                      {generatingRound ? 'Generating...' : 'Generate New Round Now'}
                    </button>
                  </div>

                  {activeRound && (
                    <div className="show-card-elevated gold-frame rounded-2xl p-6">
                      <div className="flex flex-col justify-between gap-4 border-b border-[#FFC83D]/25 pb-4 sm:flex-row sm:items-center">
                        <div>
                          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFC83D]">
                            Current Active Round
                          </p>
                          <h2 className="mt-1 font-mono text-2xl font-extrabold text-white">
                            {activeRound.roundId}
                          </h2>
                        </div>
                        <div className="flex items-center gap-6 rounded-xl border border-white/10 bg-[#10152B]/70 px-4 py-2.5 text-xs">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#C3CBE0]">Unique Viewers</p>
                            <p className="mt-0.5 font-mono text-lg font-extrabold text-white tabular-nums">
                              {activeRound.viewerCount}
                            </p>
                          </div>
                          <div className="h-7 w-px bg-white/15" />
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#C3CBE0]">Expires In</p>
                            <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-lg font-extrabold text-[#FFD12E] tabular-nums">
                              <Clock className="h-4 w-4" />
                              {formatCountdown(activeRound.expiresAt, nowMs)}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        {activeRound.recommendations.map((rec) => {
                          const stake = computeIllustrativeStake(rec.simulatedScore, 10000);
                          const meta = BETTING_OPTION_META[rec.option];
                          const dark = Boolean(meta?.darkText);
                          return (
                            <div
                              key={rec.rank}
                              className="glossy-sheen rounded-2xl border-2 border-[#FFC83D]/70 p-4 shadow-lg"
                              style={{
                                background: meta?.gradient ?? 'linear-gradient(145deg, #273760, #1D2948)',
                                color: dark ? '#10152B' : '#FFFFFF',
                              }}
                            >
                              <p
                                className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${
                                  dark ? 'text-[#3A2B00]' : 'text-white/85'
                                }`}
                              >
                                RECOMMENDATION 0{rec.rank}
                              </p>
                              <p className="mt-1 font-display text-2xl font-extrabold">
                                {rec.displayOption}
                              </p>
                              <p className="mt-2 font-mono text-sm font-bold tabular-nums">
                                Simulated Score: {rec.simulatedScore}%
                              </p>
                              <p
                                className={`mt-1 font-mono text-[11px] font-semibold ${
                                  dark ? 'text-[#3A2B00]' : 'text-white/85'
                                }`}
                              >
                                Demo Stake ($10k): ${stake.suggested} (${stake.min}–${stake.max})
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Admin Manual Recommendation Picker */}
                  <form
                    onSubmit={(e) => void handlePublishCustomRound(e)}
                    className="show-panel gold-frame space-y-5 rounded-2xl p-6"
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div>
                        <h2 className="font-display text-lg font-extrabold text-white">
                          Choose Custom Global Recommendations
                        </h2>
                        <p className="mt-0.5 text-xs text-[#C3CBE0]">
                          Manually select the exact 3 options and simulated scores pushed live to every user.
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#FFC83D]">
                        $100–$900 stake guide ($10k capital)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {[0, 1, 2].map((idx) => {
                        const previewStake = computeIllustrativeStake(customScores[idx], 10000);
                        const selectedMeta = BETTING_OPTION_META[customOptions[idx]];
                        return (
                          <div
                            key={idx}
                            className="overflow-hidden rounded-2xl border-2 bg-[#192444] shadow-lg"
                            style={{ borderColor: selectedMeta?.hex ?? '#FFC83D' }}
                          >
                            <div
                              className="glossy-sheen flex items-center justify-between px-4 py-2"
                              style={{
                                background: selectedMeta?.gradient ?? '#202D4D',
                                color: selectedMeta?.darkText ? '#10152B' : '#FFFFFF',
                              }}
                            >
                              <span className="font-mono text-[11px] font-extrabold tracking-wider">
                                RECOMMENDATION 0{idx + 1}
                              </span>
                              <span className="font-display text-xs font-extrabold">
                                {selectedMeta?.displayName ?? customOptions[idx]}
                              </span>
                            </div>
                            <div className="space-y-3 p-4">
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-[#C3CBE0]">
                                  Betting Option
                                </label>
                                <select
                                  value={customOptions[idx]}
                                  onChange={(e) => {
                                    const next: [string, string, string] = [...customOptions] as [
                                      string,
                                      string,
                                      string,
                                    ];
                                    next[idx] = e.target.value;
                                    setCustomOptions(next);
                                  }}
                                  className={SELECT_CLASS}
                                >
                                  {ALL_BETTING_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-[#C3CBE0]">
                                  Simulated Score (1–99%)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={customScores[idx]}
                                  onChange={(e) => {
                                    const next: [number, number, number] = [...customScores] as [
                                      number,
                                      number,
                                      number,
                                    ];
                                    next[idx] = Number(e.target.value);
                                    setCustomScores(next);
                                  }}
                                  className={`${INPUT_CLASS} font-mono`}
                                />
                              </div>
                              <p className="font-mono text-[11px] text-[#C3CBE0]">
                                Demo Stake on $10,000:{' '}
                                <span className="font-bold text-[#FFD12E]">${previewStake.suggested}</span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-[#C3CBE0]">
                        {new Set(customOptions).size !== 3
                          ? '⚠ Select 3 distinct options to publish.'
                          : 'Publishing replaces the current round for all connected users immediately.'}
                      </p>
                      <button
                        type="submit"
                        disabled={publishingCustom || new Set(customOptions).size !== 3}
                        className="btn-premium px-5 py-2.5 text-xs whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {publishingCustom ? 'Publishing...' : 'Publish Selected Round'}
                      </button>
                    </div>
                  </form>

                  {/* Rounds History */}
                  <div className="show-panel overflow-hidden rounded-2xl">
                    <div className="border-b border-[#FFC83D]/20 bg-[#192444] px-5 py-4">
                      <h2 className="font-display text-base font-bold text-white">
                        Previous Recommendation Rounds
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#FFC83D]">
                            <th className="px-5 py-3 font-bold">Round ID</th>
                            <th className="px-5 py-3 font-bold">Status</th>
                            <th className="px-5 py-3 font-bold">Options</th>
                            <th className="px-5 py-3 font-bold">Scores</th>
                            <th className="px-5 py-3 font-bold">Viewers</th>
                            <th className="px-5 py-3 text-right font-bold">Generated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {rounds.map((r) => (
                            <tr key={r.id} className="hover:bg-[#202D4D]/60">
                              <td className="px-5 py-3 font-mono font-semibold text-[#FFC83D] tabular-nums">
                                {r.roundId}
                              </td>
                              <td
                                className="px-5 py-3 font-bold capitalize"
                                style={{ color: r.status === 'active' ? '#3FDA66' : '#C3CBE0' }}
                              >
                                {r.status}
                              </td>
                              <td className="px-5 py-3">
                                <div className="flex flex-wrap gap-1.5">
                                  {r.generatedOptions.map((opt) => {
                                    const meta = BETTING_OPTION_META[opt];
                                    return (
                                      <span
                                        key={opt}
                                        className="inline-flex items-center gap-1.5 rounded-md bg-[#10152B] px-2 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/12"
                                      >
                                        <span
                                          className="inline-block h-2 w-2 rounded-full"
                                          style={{ backgroundColor: meta?.hex ?? '#FFC83D' }}
                                        />
                                        {opt}
                                      </span>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="px-5 py-3 font-mono font-semibold text-[#3FDA66] tabular-nums">
                                {r.simulatedScores.map((s) => `${s}%`).join(' / ')}
                              </td>
                              <td className="px-5 py-3 font-mono text-white tabular-nums">
                                {r.viewerCount}
                              </td>
                              <td className="px-5 py-3 text-right font-mono text-[#C3CBE0] tabular-nums">
                                {formatDateTime(r.generatedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* APP SETTINGS & BACKUP TAB */}
              {tab === 'settings' && settingsDraft && (
                <div className="space-y-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                      Application Settings &amp; Backup
                    </h1>
                    <button
                      type="button"
                      onClick={() => void handleDownloadBackup()}
                      disabled={downloadingBackup}
                      className="btn-secondary px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                      <Download className="h-4 w-4" />
                      {downloadingBackup ? 'Preparing Snapshot...' : 'Download SQLite Backup'}
                    </button>
                  </div>

                  <form onSubmit={handleSaveSettings} className="show-panel space-y-6 rounded-2xl p-6">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#FFC83D]">
                        Branding &amp; Theme
                      </h2>
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label htmlFor="set-name" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Application Name
                          </label>
                          <input
                            id="set-name"
                            type="text"
                            value={settingsDraft.appName}
                            onChange={(e) => setSettingsDraft({ ...settingsDraft, appName: e.target.value })}
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label htmlFor="set-logo" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Logo URL (optional https://)
                          </label>
                          <input
                            id="set-logo"
                            type="url"
                            placeholder="https://example.com/logo.png"
                            value={settingsDraft.appLogoUrl}
                            onChange={(e) => setSettingsDraft({ ...settingsDraft, appLogoUrl: e.target.value })}
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label htmlFor="set-theme" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Surface Theme
                          </label>
                          <select
                            id="set-theme"
                            value={settingsDraft.themeMode}
                            onChange={(e) =>
                              setSettingsDraft({ ...settingsDraft, themeMode: e.target.value as ThemeMode })
                            }
                            className={SELECT_CLASS}
                          >
                            <option value="obsidian">Carnival Navy</option>
                            <option value="dark">Deep Stage</option>
                            <option value="midnight">Royal Midnight</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="set-primary" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Primary Accent Color
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={settingsDraft.primaryColor}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, primaryColor: e.target.value })
                              }
                              className="h-10 w-12 cursor-pointer rounded-xl border border-[#FFC83D]/35 bg-transparent"
                            />
                            <input
                              id="set-primary"
                              type="text"
                              value={settingsDraft.primaryColor}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, primaryColor: e.target.value })
                              }
                              className={`${INPUT_CLASS} flex-1 font-mono text-xs`}
                            />
                          </div>
                        </div>
                        <div>
                          <label htmlFor="set-secondary" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Secondary Accent Color
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={settingsDraft.secondaryColor}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, secondaryColor: e.target.value })
                              }
                              className="h-10 w-12 cursor-pointer rounded-xl border border-[#FFC83D]/35 bg-transparent"
                            />
                            <input
                              id="set-secondary"
                              type="text"
                              value={settingsDraft.secondaryColor}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, secondaryColor: e.target.value })
                              }
                              className={`${INPUT_CLASS} flex-1 font-mono text-xs`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-white/10 pt-5">
                      <h2 className="font-display text-base font-bold text-[#FFC83D]">
                        Engine &amp; Synchronization
                      </h2>
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div>
                          <label htmlFor="set-duration" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Animation Duration (3–20 sec)
                          </label>
                          <input
                            id="set-duration"
                            type="number"
                            min={3}
                            max={20}
                            value={settingsDraft.animationDurationSec}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                animationDurationSec: Number(e.target.value),
                              })
                            }
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="set-refresh" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Global Refresh Interval (1–120 min)
                          </label>
                          <input
                            id="set-refresh"
                            type="number"
                            min={1}
                            max={120}
                            value={settingsDraft.refreshIntervalMin}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                refreshIntervalMin: Number(e.target.value),
                              })
                            }
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="set-timeout" className="mb-1.5 block text-xs font-semibold text-[#C3CBE0]">
                            Inactivity Logout (minutes)
                          </label>
                          <input
                            id="set-timeout"
                            type="number"
                            min={5}
                            max={240}
                            value={settingsDraft.inactivityTimeoutMin}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                inactivityTimeoutMin: Number(e.target.value),
                              })
                            }
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-white/10 pt-5">
                      <p className="mb-3 text-xs font-bold text-[#FFC83D]">
                        Available Betting Options (minimum 3 enabled)
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {ALL_BETTING_OPTIONS.map((opt) => {
                          const enabled = settingsDraft.availableOptions.includes(opt);
                          const meta = BETTING_OPTION_META[opt];
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleToggleOption(opt)}
                              className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                                enabled
                                  ? 'shadow-md'
                                  : 'border-white/15 bg-[#10152B] text-[#C3CBE0]/55 hover:text-white'
                              }`}
                              style={
                                enabled
                                  ? {
                                      background: meta?.gradient ?? '#FFC83D',
                                      color: meta?.darkText ? '#10152B' : '#FFFFFF',
                                      borderColor: '#FFC83D',
                                    }
                                  : undefined
                              }
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-6">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-white">
                          <input
                            type="checkbox"
                            checked={settingsDraft.globalRecommendationsEnabled}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                globalRecommendationsEnabled: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#FFC83D]"
                          />
                          Enable Global Recommendations
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-white">
                          <input
                            type="checkbox"
                            checked={settingsDraft.analysisFeatureEnabled}
                            onChange={(e) =>
                              setSettingsDraft({
                                ...settingsDraft,
                                analysisFeatureEnabled: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#FFC83D]"
                          />
                          Enable START HACKING Engine
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="btn-success px-5 py-2.5 text-xs whitespace-nowrap"
                      >
                        {savingSettings ? 'Saving...' : 'Save Application Settings'}
                      </button>
                    </div>
                  </form>

                  {/* Recent Global Member Analysis Runs */}
                  <div className="show-panel overflow-hidden rounded-2xl">
                    <div className="border-b border-[#FFC83D]/20 bg-[#192444] px-5 py-4">
                      <h2 className="font-display text-base font-bold text-white">
                        Recent User Analysis Runs
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#FFC83D]">
                            <th className="px-5 py-3 font-bold">User</th>
                            <th className="px-5 py-3 font-bold">Round ID</th>
                            <th className="px-5 py-3 font-bold">Options</th>
                            <th className="px-5 py-3 text-right font-bold">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {analyses.slice(0, 20).map((row) => (
                            <tr key={row.id} className="hover:bg-[#202D4D]/60">
                              <td className="px-5 py-3 font-bold text-white">{row.username}</td>
                              <td className="px-5 py-3 font-mono text-[#FFC83D] tabular-nums">
                                {row.roundId}
                              </td>
                              <td className="px-5 py-3 text-[#C3CBE0]">
                                {row.generatedOptions.join(' · ')}
                              </td>
                              <td className="px-5 py-3 text-right font-mono text-[#C3CBE0] tabular-nums">
                                {formatDateTime(row.generatedAt)}
                              </td>
                            </tr>
                          ))}
                          {analyses.length === 0 && (
                            <tr>
                              <td colSpan={4} className="px-5 py-8 text-center text-[#C3CBE0]/75">
                                No user analysis runs recorded yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* RESET REQUESTS TAB */}
              {tab === 'resets' && (
                <div className="space-y-5">
                  <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                    Password Reset Requests
                  </h1>
                  <div className="show-panel overflow-hidden rounded-2xl">
                    {resetRequests.length === 0 ? (
                      <div className="px-6 py-12 text-center text-xs text-[#C3CBE0]">
                        No password reset requests have been submitted.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#FFC83D]/25 bg-[#192444] text-[11px] uppercase tracking-wider text-[#FFC83D]">
                              <th className="px-5 py-3.5 font-bold">Identifier</th>
                              <th className="px-5 py-3.5 font-bold">Status</th>
                              <th className="px-5 py-3.5 font-bold">Requested</th>
                              <th className="px-5 py-3.5 text-right font-bold">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/8">
                            {resetRequests.map((req) => (
                              <tr key={req.id} className="hover:bg-[#202D4D]/60">
                                <td className="px-5 py-3.5 font-bold text-white">{req.identifier}</td>
                                <td
                                  className="px-5 py-3.5 font-bold capitalize"
                                  style={{ color: req.status === 'pending' ? '#FFD12E' : '#3FDA66' }}
                                >
                                  {req.status}
                                </td>
                                <td className="px-5 py-3.5 font-mono text-[#C3CBE0] tabular-nums">
                                  {formatDateTime(req.createdAt)}
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  {req.status === 'pending' ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleResolveReset(req.id)}
                                      className="btn-success px-3 py-1.5 text-xs"
                                    >
                                      Mark Resolved
                                    </button>
                                  ) : (
                                    <span className="font-semibold text-[#C3CBE0]/70">Completed</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D1D]/80 p-4">
          <div className="show-card-elevated gold-frame w-full max-w-md rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-white">Create Approved User</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-[#C3CBE0] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label htmlFor="cu-user" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Username
                </label>
                <input
                  id="cu-user"
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cu-email" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Email
                </label>
                <input
                  id="cu-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="cu-pass" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Temporary Password
                </label>
                <input
                  id="cu-pass"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cu-plan" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Membership Plan
                  </label>
                  <select
                    id="cu-plan"
                    value={newPlan}
                    onChange={(e) => applyPlanToCreateForm(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.planName}>
                        {p.planName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cu-status" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Status
                  </label>
                  <select
                    id="cu-status"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as 'active' | 'inactive' | 'blocked')}
                    className={SELECT_CLASS}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cu-limit" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Daily Limit
                  </label>
                  <input
                    id="cu-limit"
                    type="number"
                    min={0}
                    disabled={newUnlimited}
                    value={newUnlimited ? '' : newLimit}
                    onChange={(e) => setNewLimit(Number(e.target.value))}
                    placeholder="Unlimited"
                    className={`${INPUT_CLASS} tabular-nums disabled:opacity-50`}
                  />
                  <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-[#C3CBE0]">
                    <input
                      type="checkbox"
                      checked={newUnlimited}
                      onChange={(e) => setNewUnlimited(e.target.checked)}
                      className="accent-[#FFC83D]"
                    />
                    Unlimited
                  </label>
                </div>
                <div>
                  <label htmlFor="cu-expiry" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Expiry Date
                  </label>
                  <input
                    id="cu-expiry"
                    type="date"
                    required
                    value={newExpiry}
                    onChange={(e) => setNewExpiry(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#C3CBE0] hover:bg-white/10 hover:text-white"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 py-2 text-xs">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D1D]/80 p-4">
          <div className="show-card-elevated gold-frame w-full max-w-md rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-white">
                Edit User: {editingUser.username}
              </h2>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-[#C3CBE0] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleEditUser} className="space-y-3.5">
              <div>
                <label htmlFor="eu-user" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Username
                </label>
                <input
                  id="eu-user"
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="eu-email" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Email
                </label>
                <input
                  id="eu-email"
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="eu-pass" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Reset Password (optional)
                </label>
                <input
                  id="eu-pass"
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className={INPUT_CLASS}
                />
              </div>
              {editingUser.role !== 'super_admin' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="eu-plan" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                        Plan
                      </label>
                      <select
                        id="eu-plan"
                        value={editPlan}
                        onChange={(e) => {
                          const name = e.target.value;
                          setEditPlan(name);
                          const match = plans.find((p) => p.planName === name);
                          if (match) {
                            const unlim = isUnlimitedLimit(match.dailyLimit);
                            setEditUnlimited(unlim);
                            setEditLimit(unlim ? 20 : match.dailyLimit);
                          }
                        }}
                        className={SELECT_CLASS}
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.planName}>
                            {p.planName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="eu-status" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                        Status
                      </label>
                      <select
                        id="eu-status"
                        value={editStatus}
                        onChange={(e) =>
                          setEditStatus(e.target.value as 'active' | 'inactive' | 'blocked' | 'expired')
                        }
                        className={SELECT_CLASS}
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="eu-limit" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                        Daily Limit
                      </label>
                      <input
                        id="eu-limit"
                        type="number"
                        min={0}
                        disabled={editUnlimited}
                        value={editUnlimited ? '' : editLimit}
                        onChange={(e) => setEditLimit(Number(e.target.value))}
                        placeholder="Unlimited"
                        className={`${INPUT_CLASS} tabular-nums disabled:opacity-50`}
                      />
                      <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-[#C3CBE0]">
                        <input
                          type="checkbox"
                          checked={editUnlimited}
                          onChange={(e) => setEditUnlimited(e.target.checked)}
                          className="accent-[#FFC83D]"
                        />
                        Unlimited
                      </label>
                    </div>
                    <div>
                      <label htmlFor="eu-expiry" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                        Expiry Date
                      </label>
                      <input
                        id="eu-expiry"
                        type="date"
                        required
                        value={editExpiry}
                        onChange={(e) => setEditExpiry(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#C3CBE0] hover:bg-white/10 hover:text-white"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-premium px-4 py-2 text-xs">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Membership Plan Modal */}
      {planModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D1D]/80 p-4">
          <div className="show-card-elevated gold-frame w-full max-w-md rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-white">
                {editingPlan ? `Edit Plan: ${editingPlan.planName}` : 'Create Membership Plan'}
              </h2>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-[#C3CBE0] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="space-y-4">
              <div>
                <label htmlFor="pl-name" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Plan Name
                </label>
                <input
                  id="pl-name"
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="e.g. PRO"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pl-limit" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Daily Limit
                  </label>
                  <input
                    id="pl-limit"
                    type="number"
                    min={0}
                    disabled={planUnlimited}
                    value={planUnlimited ? '' : planLimit}
                    onChange={(e) => setPlanLimit(Number(e.target.value))}
                    placeholder="Unlimited"
                    className={`${INPUT_CLASS} tabular-nums disabled:opacity-50`}
                  />
                  <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-[#C3CBE0]">
                    <input
                      type="checkbox"
                      checked={planUnlimited}
                      onChange={(e) => setPlanUnlimited(e.target.checked)}
                      className="accent-[#FFC83D]"
                    />
                    Unlimited Analyses
                  </label>
                </div>
                <div>
                  <label htmlFor="pl-dur" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                    Duration (days)
                  </label>
                  <input
                    id="pl-dur"
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={planDuration}
                    onChange={(e) => setPlanDuration(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pl-status" className="mb-1 block text-xs font-semibold text-[#C3CBE0]">
                  Status
                </label>
                <select
                  id="pl-status"
                  value={planStatus}
                  onChange={(e) => setPlanStatus(e.target.value as 'active' | 'inactive')}
                  className={SELECT_CLASS}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#C3CBE0] hover:bg-white/10 hover:text-white"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 py-2 text-xs">
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Analysis History Modal */}
      {historyTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D1D]/80 p-4">
          <div className="show-card-elevated gold-frame max-h-[82vh] w-full max-w-2xl overflow-hidden rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-white">
                Analysis History · <span className="text-[#FFC83D]">{historyTarget.username}</span>
              </h2>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-[#C3CBE0] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-auto">
              {historyRows.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#C3CBE0]">
                  No analysis runs found for this user.
                </p>
              ) : (
                <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#FFC83D]/25 text-[11px] uppercase tracking-wider text-[#FFC83D]">
                      <th className="py-2.5 pr-4 font-bold">Round ID</th>
                      <th className="py-2.5 pr-4 font-bold">Options</th>
                      <th className="py-2.5 pr-4 font-bold">Scores</th>
                      <th className="py-2.5 text-right font-bold">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {historyRows.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 font-mono font-semibold text-[#FFC83D] tabular-nums">
                          {row.roundId}
                        </td>
                        <td className="py-2.5 pr-4 text-white">{row.generatedOptions.join(' · ')}</td>
                        <td className="py-2.5 pr-4 font-mono font-semibold text-[#3FDA66] tabular-nums">
                          {row.simulatedScores.map((s) => `${s}%`).join(' / ')}
                        </td>
                        <td className="py-2.5 text-right font-mono text-[#C3CBE0] tabular-nums">
                          {formatDateTime(row.generatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
