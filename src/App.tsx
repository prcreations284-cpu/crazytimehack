import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, setAuthToken } from './lib/api.ts';
import type {
  AnalysisRecord,
  AppSettings,
  GlobalRecommendationRound,
  PublicBranding,
  PublicUser,
  SetupStatus,
  ThemeMode,
} from './types.ts';
import { AuthView } from './components/AuthView.tsx';
import { UserDashboard } from './components/UserDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AnalysisOverlay } from './components/AnalysisOverlay.tsx';
import { FloatingRoundWidget } from './components/FloatingRoundWidget.tsx';

type ViewMode = 'dashboard' | 'admin';

function resolveCanvasBg(theme: ThemeMode): string {
  if (theme === 'dark') return '#141B35';
  if (theme === 'midnight') return '#0D1226';
  return '#10152B';
}

function applyBrandingToDocument(branding: PublicBranding): void {
  const root = document.documentElement;
  root.style.setProperty('--accent-primary', branding.primaryColor || '#FFC83D');
  root.style.setProperty('--accent-secondary', branding.secondaryColor || '#8737D5');
  root.style.setProperty('--canvas-bg', resolveCanvasBg(branding.themeMode || 'obsidian'));
  if (branding.appName) {
    document.title = branding.appName;
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [history, setHistory] = useState<AnalysisRecord[]>([]);
  const [currentRound, setCurrentRound] = useState<GlobalRecommendationRound | null>(null);
  const [syncedRoundVisible, setSyncedRoundVisible] = useState(false);
  const [view, setView] = useState<ViewMode>('dashboard');
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Analysis animation & synchronization
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const pendingResultRef = useRef<{
    user: PublicUser;
    history: AnalysisRecord[];
    currentRound: GlobalRecommendationRound;
  } | null>(null);
  const animationDoneRef = useRef(false);

  const applyCompletedAnalysis = useCallback(() => {
    const result = pendingResultRef.current;
    if (!result) return;
    setUser(result.user);
    setHistory(result.history);
    setCurrentRound(result.currentRound);
    setSyncedRoundVisible(true);
    pendingResultRef.current = null;
    animationDoneRef.current = false;
    setAnalyzing(false);
    setIsGenerating(false);
  }, []);

  const handleLogout = useCallback(async (notice?: string) => {
    try {
      await api.logout();
    } catch {
      // Clear client state even if network request fails
    }
    setAuthToken(null);
    setUser(null);
    setSettings(null);
    setHistory([]);
    setCurrentRound(null);
    setSyncedRoundVisible(false);
    setView('dashboard');
    setAnalyzing(false);
    setIsGenerating(false);
    pendingResultRef.current = null;
    if (notice) setSessionNotice(notice);
  }, []);

  // Boot: inspect setup status + branding, restore session only when cookie exists
  useEffect(() => {
    let active = true;
    const boot = async () => {
      try {
        const status = await api.getSetupStatus();
        if (!active) return;
        setSetupStatus(status);
        applyBrandingToDocument(status.branding);

        if (status.hasSession) {
          try {
            const me = await api.me();
            if (!active) return;
            setUser(me.user);
            setSettings(me.settings);
            applyBrandingToDocument(me.settings);
            setHistory(me.history);
            setCurrentRound(me.currentRound);
            // If user already viewed/synced current round, show it immediately
            if (me.currentRound && me.history.some((h) => h.roundId === me.currentRound?.roundId)) {
              setSyncedRoundVisible(true);
            }
            setView(me.user.role === 'super_admin' ? 'admin' : 'dashboard');
          } catch {
            // Session expired — remain on login view
          }
        }
      } catch (err) {
        console.error('Initialization failed:', err);
      } finally {
        if (active) setBooting(false);
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, []);

  // Real-time Server-Sent Events (SSE) + polling fallback for global recommendation sync
  useEffect(() => {
    if (!user) return;
    let closed = false;
    let eventSource: EventSource | null = null;

    try {
      eventSource = new EventSource('/api/recommendations/stream', { withCredentials: true });
      eventSource.addEventListener('round', (evt) => {
        if (closed) return;
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as GlobalRecommendationRound | null;
          setCurrentRound(parsed);
        } catch {
          // Ignore malformed event
        }
      });
      eventSource.addEventListener('settings', (evt) => {
        if (closed) return;
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as AppSettings;
          setSettings(parsed);
          applyBrandingToDocument(parsed);
        } catch {
          // Ignore
        }
      });
    } catch {
      // Fallback polling handles synchronization if SSE is unavailable
    }

    const pollId = window.setInterval(() => {
      void api
        .getCurrentRecommendation()
        .then((res) => {
          if (!closed) {
            setCurrentRound(res.enabled ? res.round : null);
          }
        })
        .catch(() => {
          // Ignore transient polling failures
        });
    }, 20_000);

    return () => {
      closed = true;
      eventSource?.close();
      window.clearInterval(pollId);
    };
  }, [user]);

  // Gentle keep-alive ping to refresh rolling session expiry (no automatic inactivity logout)
  useEffect(() => {
    if (!user) return;
    const pingId = window.setInterval(() => {
      void api.ping().catch(() => {});
    }, 5 * 60 * 1000);
    return () => window.clearInterval(pingId);
  }, [user]);

  const handleSettingsUpdated = useCallback((updated: AppSettings) => {
    setSettings(updated);
    applyBrandingToDocument(updated);
    setSetupStatus((prev) =>
      prev
        ? {
            ...prev,
            branding: {
              appName: updated.appName,
              appLogoUrl: updated.appLogoUrl,
              primaryColor: updated.primaryColor,
              secondaryColor: updated.secondaryColor,
              themeMode: updated.themeMode,
            },
          }
        : prev,
    );
  }, []);

  const handleAuthenticated = async (payload: {
    token: string;
    user: PublicUser;
    settings: AppSettings;
    currentRound: GlobalRecommendationRound | null;
  }) => {
    setAuthToken(payload.token);
    setSessionNotice(null);
    setUser(payload.user);
    handleSettingsUpdated(payload.settings);
    setCurrentRound(payload.currentRound);
    setSyncedRoundVisible(false);
    setView(payload.user.role === 'super_admin' ? 'admin' : 'dashboard');

    try {
      const dash = await api.getDashboard();
      setUser(dash.user);
      handleSettingsUpdated(dash.settings);
      setHistory(dash.history);
      setCurrentRound(dash.currentRound);
      if (dash.currentRound && dash.history.some((h) => h.roundId === dash.currentRound?.roundId)) {
        setSyncedRoundVisible(true);
      }
    } catch {
      // Fresh state already applied
    }
  };

  const handleStartHacking = async () => {
    if (isGenerating || analyzing) return;
    setAnalysisError(null);
    setIsGenerating(true);
    pendingResultRef.current = null;
    animationDoneRef.current = false;
    setAnalyzing(true);

    try {
      const res = await api.generateAnalysis();
      pendingResultRef.current = {
        user: res.user,
        history: res.history,
        currentRound: res.currentRound,
      };
      if (animationDoneRef.current) {
        applyCompletedAnalysis();
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to synchronize simulated analysis.';
      setAnalysisError(msg);
      setIsGenerating(false);
    }
  };

  const handleAnimationComplete = () => {
    animationDoneRef.current = true;
    if (pendingResultRef.current) {
      applyCompletedAnalysis();
    }
  };

  const handleCancelOverlay = () => {
    setAnalyzing(false);
    setAnalysisError(null);
    setIsGenerating(false);
    pendingResultRef.current = null;
    animationDoneRef.current = false;
  };

  const handleRefreshGlobalRound = useCallback(async () => {
    const res = await api.getCurrentRecommendation();
    setCurrentRound(res.enabled ? res.round : null);
    if (res.enabled && res.round) {
      setSyncedRoundVisible(true);
    }
  }, []);

  const handleQuickGenerateRound = useCallback(async () => {
    const res = await api.adminGenerateGlobalRound();
    setCurrentRound(res.round);
    setSyncedRoundVisible(true);
  }, []);

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#10152B] text-white">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/15 border-t-[#FFC83D]" />
        <p className="mt-4 font-display text-sm font-semibold tracking-wider text-[#FFD12E]">
          Loading Crazy Time AI Terminal...
        </p>
      </div>
    );
  }

  if (!user || !settings) {
    return (
      <AuthView
        setupStatus={setupStatus}
        sessionNotice={sessionNotice}
        onAuthenticated={(payload) => {
          void handleAuthenticated({ ...payload, currentRound: null });
        }}
        onSetupComplete={() => {
          setSetupStatus((prev) =>
            prev
              ? { ...prev, adminConfigured: true }
              : {
                  adminConfigured: true,
                  usingEnvAdmin: false,
                  branding: {
                    appName: 'Crazy Time AI Terminal',
                    appLogoUrl: '',
                    primaryColor: '#10F58A',
                    secondaryColor: '#8B5CF6',
                    themeMode: 'obsidian',
                  },
                },
          );
        }}
      />
    );
  }

  if (view === 'admin' && user.role === 'super_admin') {
    return (
      <>
        <AdminDashboard
          currentUser={user}
          onBackToDashboard={async () => {
            setView('dashboard');
            try {
              const dash = await api.getDashboard();
              setUser(dash.user);
              handleSettingsUpdated(dash.settings);
              setHistory(dash.history);
              setCurrentRound(dash.currentRound);
            } catch {
              // Keep existing state
            }
          }}
          onSettingsUpdated={handleSettingsUpdated}
          onRoundUpdated={(round) => setCurrentRound(round)}
          onLogout={() => void handleLogout()}
        />
        <FloatingRoundWidget
          currentRound={currentRound}
          enabled={settings.globalRecommendationsEnabled}
          isAdmin
          onRefresh={handleRefreshGlobalRound}
          onGenerateNewRound={handleQuickGenerateRound}
        />
      </>
    );
  }

  return (
    <>
      <UserDashboard
        user={user}
        settings={settings}
        history={history}
        currentRound={currentRound}
        syncedRoundVisible={syncedRoundVisible}
        onStartHacking={() => void handleStartHacking()}
        onOpenAdmin={() => setView('admin')}
        onLogout={() => void handleLogout()}
        actionError={analyzing ? null : analysisError}
        isGenerating={isGenerating}
      />

      {analyzing && (
        <AnalysisOverlay
          durationSec={settings.animationDurationSec}
          errorMessage={analysisError}
          onCancel={handleCancelOverlay}
          onComplete={handleAnimationComplete}
        />
      )}

      {!analyzing && (
        <FloatingRoundWidget
          currentRound={currentRound}
          enabled={settings.globalRecommendationsEnabled}
          isAdmin={user.role === 'super_admin'}
          onRefresh={handleRefreshGlobalRound}
          onGenerateNewRound={user.role === 'super_admin' ? handleQuickGenerateRound : undefined}
        />
      )}
    </>
  );
}
