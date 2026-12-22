import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  clearSessionCookie,
  extractAuthToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isHttpsRequest,
  setPersistentFallbackSecret,
  setSessionCookie,
  verifyCsrfForCookieAuth,
  verifyPassword,
} from './server/auth.ts';
import { SqliteStore, type StoredSession, type StoredUser } from './server/store.ts';
import {
  ALL_BETTING_OPTIONS,
  type AppSettings,
  type GlobalRecommendationRound,
  type PublicUser,
} from './src/types.ts';
import {
  computeRemainingCredits,
  isMembershipExpired,
  isUnlimitedLimit,
  isValidHexColor,
  isValidHttpUrl,
} from './src/utils/simulation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authPublicUser?: PublicUser;
  authSession?: StoredSession;
  authTokenHash?: string;
}

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').max(255),
  password: z.string().min(1, 'Password is required').max(200),
  rememberMe: z.boolean().optional().default(false),
});

const bootstrapAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(50)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, underscores, dots, or hyphens'),
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
});

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').max(255),
});

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid username characters'),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(200),
  accountStatus: z.enum(['active', 'blocked', 'inactive']).default('active'),
  membershipType: z.string().trim().min(1).max(40).default('FREE'),
  membershipExpiry: z.string().min(1),
  dailyAnalysisLimit: z.number().int().min(-1).max(100000),
});

const updateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid username characters')
    .optional(),
  email: z.string().trim().email().max(255).optional(),
  password: z.string().min(6).max(200).optional(),
  accountStatus: z.enum(['active', 'blocked', 'inactive', 'expired']).optional(),
  membershipType: z.string().trim().min(1).max(40).optional(),
  membershipExpiry: z.string().min(1).optional(),
  dailyAnalysisLimit: z.number().int().min(-1).max(100000).optional(),
});

const createPlanSchema = z.object({
  planName: z.string().trim().min(2).max(40),
  dailyLimit: z.number().int().min(-1).max(100000),
  durationDays: z.number().int().min(1).max(3650),
  status: z.enum(['active', 'inactive']).default('active'),
});

const updatePlanSchema = z.object({
  planName: z.string().trim().min(2).max(40).optional(),
  dailyLimit: z.number().int().min(-1).max(100000).optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const updateSettingsSchema = z.object({
  appName: z.string().trim().min(2).max(80).optional(),
  appLogoUrl: z
    .string()
    .max(500)
    .refine((v) => isValidHttpUrl(v), 'Logo URL must start with http:// or https://')
    .optional(),
  primaryColor: z
    .string()
    .refine((v) => isValidHexColor(v), 'Primary color must be a valid 6-digit hex color')
    .optional(),
  secondaryColor: z
    .string()
    .refine((v) => isValidHexColor(v), 'Secondary color must be a valid 6-digit hex color')
    .optional(),
  themeMode: z.enum(['obsidian', 'dark', 'midnight']).optional(),
  animationDurationSec: z.number().int().min(3).max(20).optional(),
  refreshIntervalMin: z.number().int().min(1).max(120).optional(),
  availableOptions: z
    .array(z.string())
    .min(3)
    .max(8)
    .refine(
      (opts) => opts.every((o) => ALL_BETTING_OPTIONS.includes(o.trim().toUpperCase())),
      'Invalid betting option',
    )
    .optional(),
  analysisFeatureEnabled: z.boolean().optional(),
  globalRecommendationsEnabled: z.boolean().optional(),
  inactivityTimeoutMin: z.number().int().min(5).max(240).optional(),
});

function formatZodError(err: z.ZodError): string {
  return err.issues[0]?.message || 'Invalid request data.';
}

async function main() {
  const store = new SqliteStore();
  store.init();

  // Persist a stable HMAC session secret in SQLite if SESSION_SECRET env var is unset,
  // so logged-in users never lose their session on server restarts or redeploys.
  if (!process.env.SESSION_SECRET) {
    setPersistentFallbackSecret(
      store.getOrCreateInternalSecret(() => crypto.randomBytes(32).toString('hex')),
    );
  }

  // Seed permanent Super Admin from env vars ONLY if no super_admin exists yet.
  // Never overwrites or recreates an existing Super Admin during redeploys.
  const envAdminPassword = process.env.ADMIN_PASSWORD?.trim() || '';
  const envAdminUsername = process.env.ADMIN_USERNAME?.trim() || '';
  const envAdminEmail = process.env.ADMIN_EMAIL?.trim() || '';

  if (envAdminPassword && !store.hasSuperAdmin()) {
    const farFuture = new Date();
    farFuture.setFullYear(farFuture.getFullYear() + 25);
    store.createUser({
      username: envAdminUsername || 'superadmin',
      email: envAdminEmail || 'admin@crazytime.local',
      passwordHash: hashPassword(envAdminPassword),
      role: 'super_admin',
      accountStatus: 'active',
      membershipType: 'VIP',
      membershipExpiry: farFuture.toISOString(),
      dailyAnalysisLimit: -1,
    });
    console.log('Initialized permanent Super Admin account from environment variables.');
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Production security headers (omit X-Frame-Options so AI Studio iframe preview works)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // --- SSE BROADCAST HUB FOR REAL-TIME GLOBAL SYNCHRONIZATION ---
  const sseClients = new Set<{ res: Response; userId: number }>();

  const broadcastEvent = (event: string, data: unknown) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      try {
        client.res.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  // Automatic round refresh scheduler (checks every 10 seconds without generating extra rounds on restart)
  const refreshTimer = setInterval(() => {
    try {
      const settings = store.getSettings();
      if (!settings.globalRecommendationsEnabled) return;
      const { round, created } = store.ensureActiveGlobalRound();
      if (created) {
        broadcastEvent('round', round);
      }
    } catch (err) {
      console.error('Global recommendation scheduler error:', err);
    }
  }, 10_000);
  refreshTimer.unref();

  // Brute-force protection (simple in-memory limiter per IP)
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();
  const checkAuthRateLimit = (req: Request, res: Response): boolean => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const record = loginAttempts.get(key);
    if (!record || record.resetAt < now) {
      loginAttempts.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (record.count >= 25) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
      return false;
    }
    record.count += 1;
    return true;
  };

  // Rolling 365-day persistent session (browser max cookie age is 400 days).
  // Approved users never lose access unless they sign out or an admin blocks/deactivates/expires them.
  const PERSISTENT_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;
  const RENEW_SESSION_THRESHOLD_MS = 180 * 24 * 60 * 60 * 1000;

  const issueSession = (
    req: Request,
    res: Response,
    userId: number,
    rememberMe: boolean,
  ): { token: string; expiresAt: string } => {
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + PERSISTENT_SESSION_TTL_MS);
    store.createSession(tokenHash, userId, rememberMe || true, expiresAt);
    setSessionCookie(req, res, token, expiresAt);
    return { token, expiresAt: expiresAt.toISOString() };
  };

  const maybeRenewPersistentSession = (req: AuthedRequest, res: Response): void => {
    if (!req.authSession || !req.authTokenHash) return;
    const remainingMs = new Date(req.authSession.expiresAt).getTime() - Date.now();
    if (remainingMs < RENEW_SESSION_THRESHOLD_MS) {
      const nextExpiry = new Date(Date.now() + PERSISTENT_SESSION_TTL_MS);
      store.extendSession(req.authTokenHash, nextExpiry);
      const { token } = extractAuthToken(req);
      if (token) setSessionCookie(req, res, token, nextExpiry);
    }
  };

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    try {
      const { token, source } = extractAuthToken(req);
      if (!token || !source) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (source === 'cookie' && !verifyCsrfForCookieAuth(req)) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }

      const tokenHash = hashSessionToken(token);
      const session = store.findSession(tokenHash);
      if (!session) {
        clearSessionCookie(req, res);
        res.status(401).json({ error: 'Session expired or invalid.' });
        return;
      }

      const nowMs = Date.now();
      if (new Date(session.expiresAt).getTime() <= nowMs) {
        store.deleteSession(tokenHash);
        clearSessionCookie(req, res);
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }

      const user = store.findUserById(session.userId);
      if (!user) {
        store.deleteSession(tokenHash);
        clearSessionCookie(req, res);
        res.status(401).json({ error: 'Account no longer exists.' });
        return;
      }

      if (user.accountStatus === 'blocked') {
        store.deleteSessionsForUser(user.id);
        clearSessionCookie(req, res);
        res.status(403).json({ error: 'Account access has been blocked by an administrator.' });
        return;
      }

      if (user.accountStatus === 'inactive') {
        store.deleteSessionsForUser(user.id);
        clearSessionCookie(req, res);
        res.status(403).json({ error: 'Account is currently inactive. Contact your administrator.' });
        return;
      }

      if (user.role !== 'super_admin' && isMembershipExpired(user.membershipExpiry)) {
        res.status(403).json({ error: 'Membership has expired. Request renewal from your administrator.' });
        return;
      }

      const publicUser = store.getPublicUser(user.id);
      if (!publicUser) {
        res.status(401).json({ error: 'User profile unavailable.' });
        return;
      }

      if (nowMs - new Date(session.lastActiveAt).getTime() > 30_000) {
        store.touchSession(tokenHash);
      }

      req.authUser = user;
      req.authPublicUser = publicUser;
      req.authSession = session;
      req.authTokenHash = tokenHash;
      next();
    } catch (error) {
      console.error('Auth verification error:', error);
      res.status(500).json({ error: 'Authentication verification failed.' });
    }
  };

  const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || req.authUser.role !== 'super_admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  };

  // --- HEALTH CHECK (RENDER) ---

  app.get('/api/health', (_req, res) => {
    try {
      const activeRound = store.getActiveGlobalRoundRaw();
      res.json({
        status: 'ok',
        database: 'sqlite',
        uptimeSec: Math.floor(process.uptime()),
        activeRoundId: activeRound?.roundId ?? null,
      });
    } catch (error) {
      console.error('Health check failed:', error);
      res.status(503).json({ status: 'error' });
    }
  });

  // --- SETUP & AUTH ROUTES ---

  app.get('/api/auth/setup-status', (req, res) => {
    try {
      const hasAdmin = store.hasSuperAdmin();
      const { token } = extractAuthToken(req);
      let hasSession = false;
      if (token) {
        const session = store.findSession(hashSessionToken(token));
        hasSession = Boolean(session && new Date(session.expiresAt).getTime() > Date.now());
      }
      res.json({
        adminConfigured: hasAdmin,
        usingEnvAdmin: Boolean(envAdminPassword),
        hasSession,
        branding: store.getPublicBranding(),
      });
    } catch (error) {
      console.error('Setup status error:', error);
      res.status(500).json({ error: 'Failed to inspect setup status.' });
    }
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    try {
      if (envAdminPassword || store.hasSuperAdmin()) {
        res.status(409).json({ error: 'Super Admin account is already configured.' });
        return;
      }

      const parsed = bootstrapAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const { username, email, password } = parsed.data;
      const farFuture = new Date();
      farFuture.setFullYear(farFuture.getFullYear() + 25);

      const adminUser = store.createUser({
        username,
        email: email.toLowerCase(),
        passwordHash: hashPassword(password),
        role: 'super_admin',
        accountStatus: 'active',
        membershipType: 'VIP',
        membershipExpiry: farFuture.toISOString(),
        dailyAnalysisLimit: -1,
      });

      store.touchUserLogin(adminUser.id);
      store.logActivity(adminUser.id, 'Super Admin initialized');
      const { token, expiresAt } = issueSession(req, res, adminUser.id, true);
      const settings = store.getSettings();
      const currentRound = store.ensureActiveGlobalRound().round;

      res.status(201).json({ token, expiresAt, user: adminUser, settings, currentRound });
    } catch (error) {
      console.error('Bootstrap admin failed:', error);
      res.status(500).json({ error: 'Unable to initialize Super Admin account.' });
    }
  });

  const handleLogin = (req: Request, res: Response, requiredRole?: 'super_admin') => {
    if (!checkAuthRateLimit(req, res)) return;
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const { identifier, password, rememberMe } = parsed.data;
      const user = store.findUserByIdentifier(identifier);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid username/email or password.' });
        return;
      }

      if (requiredRole === 'super_admin' && user.role !== 'super_admin') {
        res.status(403).json({ error: 'Super Admin authorization required.' });
        return;
      }

      if (user.accountStatus === 'blocked') {
        res.status(403).json({ error: 'This account has been blocked by an administrator.' });
        return;
      }

      if (user.accountStatus === 'inactive') {
        res.status(403).json({ error: 'This account is inactive and pending approval.' });
        return;
      }

      if (user.role !== 'super_admin' && isMembershipExpired(user.membershipExpiry)) {
        res.status(403).json({ error: 'Your membership has expired. Contact an administrator to renew.' });
        return;
      }

      store.touchUserLogin(user.id);
      store.logActivity(user.id, requiredRole === 'super_admin' ? 'Admin login' : 'User login');
      const { token, expiresAt } = issueSession(req, res, user.id, rememberMe);
      const publicUser = store.getPublicUser(user.id);
      const settings = store.getSettings();
      const currentRound = store.ensureActiveGlobalRound().round;

      res.json({ token, expiresAt, user: publicUser, settings, currentRound });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Login service encountered an error.' });
    }
  };

  app.post('/api/auth/login', (req, res) => {
    handleLogin(req, res);
  });

  app.post('/api/auth/admin-login', (req, res) => {
    handleLogin(req, res, 'super_admin');
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    try {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      store.createPasswordResetRequest(parsed.data.identifier);
      res.json({
        message: 'If an account matches that identifier, your reset request has been submitted for administrator review.',
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Could not submit reset request.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    try {
      const { token } = extractAuthToken(req);
      if (token) {
        const tokenHash = hashSessionToken(token);
        const session = store.findSession(tokenHash);
        if (session) {
          store.logActivity(session.userId, 'Logout');
          store.deleteSession(tokenHash);
        }
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ error: 'Logout failed.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    try {
      maybeRenewPersistentSession(req, res);
      const settings = store.getSettings();
      const { round, created } = store.ensureActiveGlobalRound();
      if (created) broadcastEvent('round', round);
      const history = store.listAnalysesForUser(req.authUser!.id, 25);
      res.json({
        user: req.authPublicUser,
        settings,
        history,
        currentRound: settings.globalRecommendationsEnabled ? round : null,
      });
    } catch (error) {
      console.error('Fetch me error:', error);
      res.status(500).json({ error: 'Failed to load profile.' });
    }
  });

  app.post('/api/auth/ping', requireAuth, (req: AuthedRequest, res) => {
    try {
      if (req.authTokenHash) store.touchSession(req.authTokenHash);
      maybeRenewPersistentSession(req, res);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to refresh session.' });
    }
  });

  // --- GLOBAL SYNCHRONIZED RECOMMENDATIONS & USER DASHBOARD ---

  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    try {
      const settings = store.getSettings();
      const { round, created } = store.ensureActiveGlobalRound();
      if (created) broadcastEvent('round', round);
      const user = store.getPublicUser(req.authUser!.id);
      const history = store.listAnalysesForUser(req.authUser!.id, 25);
      res.json({
        user,
        settings,
        history,
        currentRound: settings.globalRecommendationsEnabled ? round : null,
      });
    } catch (error) {
      console.error('Dashboard error:', error);
      res.status(500).json({ error: 'Failed to load dashboard.' });
    }
  });

  app.get('/api/recommendations/current', requireAuth, (req: AuthedRequest, res) => {
    try {
      const settings = store.getSettings();
      if (!settings.globalRecommendationsEnabled) {
        res.json({ enabled: false, round: null });
        return;
      }
      const { round, created } = store.ensureActiveGlobalRound();
      if (created) broadcastEvent('round', round);
      store.recordRoundView(round.roundId, req.authUser!.id);
      const refreshedRound = store.getActiveGlobalRoundRaw() ?? round;
      res.json({ enabled: true, round: refreshedRound });
    } catch (error) {
      console.error('Current recommendation error:', error);
      res.status(500).json({ error: 'Failed to retrieve global recommendations.' });
    }
  });

  // Server-Sent Events stream for real-time global round synchronization across ALL connected users
  app.get('/api/recommendations/stream', requireAuth, (req: AuthedRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const client = { res, userId: req.authUser!.id };
    sseClients.add(client);

    // Send current state immediately on connect
    const settings = store.getSettings();
    const { round } = store.ensureActiveGlobalRound();
    if (settings.globalRecommendationsEnabled) {
      store.recordRoundView(round.roundId, req.authUser!.id);
      res.write(`event: round\ndata: ${JSON.stringify(round)}\n\n`);
    } else {
      res.write(`event: round\ndata: ${JSON.stringify(null)}\n\n`);
    }
    res.write(`event: settings\ndata: ${JSON.stringify(settings)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(client);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
  });

  // START HACKING: Returns the EXACT SAME global active recommendation round to every user
  app.post('/api/analyses/generate', requireAuth, (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const settings = store.getSettings();

      if (!settings.analysisFeatureEnabled && user.role !== 'super_admin') {
        res.status(503).json({ error: 'The simulation engine is currently paused by an administrator.' });
        return;
      }

      if (!settings.globalRecommendationsEnabled && user.role !== 'super_admin') {
        res.status(503).json({ error: 'Global recommendations are temporarily disabled by an administrator.' });
        return;
      }

      const usedToday = store.countAnalysesTodayForUser(user.id);
      const isUnlimited = user.role === 'super_admin' || isUnlimitedLimit(user.dailyAnalysisLimit);
      const remaining = computeRemainingCredits(user.dailyAnalysisLimit, usedToday);

      if (!isUnlimited && remaining <= 0) {
        res.status(429).json({
          error: `Daily analysis limit reached (${user.dailyAnalysisLimit}/${user.dailyAnalysisLimit}). Credits reset at 00:00 UTC.`,
        });
        return;
      }

      const { round, created } = store.ensureActiveGlobalRound();
      if (created) {
        broadcastEvent('round', round);
      }

      const record = store.recordUserAnalysis(user.id, round);
      store.logActivity(user.id, `Synced global round ${round.roundId}`);

      const updatedUser = store.getPublicUser(user.id);
      const history = store.listAnalysesForUser(user.id, 25);
      const updatedRound: GlobalRecommendationRound = store.getActiveGlobalRoundRaw() ?? round;

      res.status(201).json({
        analysis: record,
        currentRound: updatedRound,
        user: updatedUser,
        history,
      });
    } catch (error) {
      console.error('Generate analysis error:', error);
      res.status(500).json({ error: 'Failed to synchronize simulated analysis.' });
    }
  });

  // --- ADMIN ROUTES (SUPER ADMIN ONLY) ---

  app.get('/api/admin/overview', requireAuth, requireAdmin, (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.json({
        analytics: store.getAnalytics(),
        users: store.listPublicUsers(search, statusFilter),
        plans: store.listMembershipPlans(),
        rounds: store.listGlobalRecommendations(40),
        analyses: store.listAllAnalyses(60),
        settings: store.getSettings(),
        activities: store.listActivities(50),
        resetRequests: store.listPasswordResetRequests(),
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      res.status(500).json({ error: 'Failed to load administrator overview.' });
    }
  });

  const manualRoundSchema = z.object({
    options: z.array(z.string()).length(3).optional(),
    scores: z.array(z.number().int().min(1).max(99)).length(3).optional(),
  });

  // Manual global recommendation round generation — random OR admin-chosen options/scores; immediately updates ALL users via SSE
  app.post('/api/admin/recommendations/generate', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const parsed = manualRoundSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      let override: { options: string[]; scores: number[] } | undefined;
      if (parsed.data.options) {
        const normalizedOpts = parsed.data.options.map((o) => o.trim().toUpperCase());
        if (normalizedOpts.some((o) => !ALL_BETTING_OPTIONS.includes(o))) {
          res.status(400).json({ error: 'One or more selected betting options are invalid.' });
          return;
        }
        if (new Set(normalizedOpts).size !== 3) {
          res.status(400).json({ error: 'Please select 3 distinct betting options.' });
          return;
        }
        const scores = parsed.data.scores ?? [76, 62, 48];
        override = { options: normalizedOpts, scores };
      }

      const round = store.forceGenerateGlobalRound(override);
      store.logActivity(
        req.authUser!.id,
        override
          ? `Published custom global round ${round.roundId}: ${round.generatedOptions.join(', ')}`
          : `Manually generated global round ${round.roundId}`,
      );
      broadcastEvent('round', round);
      res.status(201).json({
        round,
        rounds: store.listGlobalRecommendations(40),
      });
    } catch (error) {
      console.error('Manual round generation error:', error);
      res.status(500).json({ error: 'Failed to generate global recommendation round.' });
    }
  });

  app.post('/api/admin/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const data = parsed.data;
      if (store.findUserByIdentifier(data.username) || store.findUserByIdentifier(data.email)) {
        res.status(409).json({ error: 'A user with that username or email already exists.' });
        return;
      }

      const expiryDate = new Date(data.membershipExpiry);
      if (Number.isNaN(expiryDate.getTime())) {
        res.status(400).json({ error: 'Invalid membership expiration date.' });
        return;
      }

      const created = store.createUser({
        username: data.username,
        email: data.email.toLowerCase(),
        passwordHash: hashPassword(data.password),
        role: 'user',
        accountStatus: data.accountStatus,
        membershipType: data.membershipType,
        membershipExpiry: expiryDate.toISOString(),
        dailyAnalysisLimit: data.dailyAnalysisLimit,
      });

      store.logActivity(req.authUser!.id, `Created user ${created.username}`);
      res.status(201).json({ user: created });
    } catch (error) {
      console.error('Admin create user error:', error);
      res.status(500).json({ error: 'Failed to create user.' });
    }
  });

  app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid user id.' });
        return;
      }
      const target = store.findUserById(id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const parsed = updateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const data = parsed.data;

      if (target.role === 'super_admin' && (data.accountStatus === 'blocked' || data.accountStatus === 'inactive')) {
        res.status(400).json({ error: 'Cannot block or deactivate a Super Admin account.' });
        return;
      }

      if (data.username && data.username.toLowerCase() !== target.username.toLowerCase()) {
        const dupe = store.findUserByIdentifier(data.username);
        if (dupe && dupe.id !== target.id) {
          res.status(409).json({ error: 'Username is already taken.' });
          return;
        }
      }
      if (data.email && data.email.toLowerCase() !== target.email.toLowerCase()) {
        const dupe = store.findUserByIdentifier(data.email);
        if (dupe && dupe.id !== target.id) {
          res.status(409).json({ error: 'Email is already in use.' });
          return;
        }
      }

      let expiryIso: string | undefined;
      if (data.membershipExpiry) {
        const parsedDate = new Date(data.membershipExpiry);
        if (Number.isNaN(parsedDate.getTime())) {
          res.status(400).json({ error: 'Invalid membership expiration date.' });
          return;
        }
        expiryIso = parsedDate.toISOString();
      }

      const updated = store.updateUser(id, {
        username: data.username,
        email: data.email?.toLowerCase(),
        passwordHash: data.password ? hashPassword(data.password) : undefined,
        accountStatus: data.accountStatus,
        membershipType: data.membershipType,
        membershipExpiry: expiryIso,
        dailyAnalysisLimit: data.dailyAnalysisLimit,
      });

      if (data.accountStatus === 'blocked' || data.accountStatus === 'inactive') {
        store.deleteSessionsForUser(id);
      }

      store.logActivity(req.authUser!.id, `Updated user ${target.username}`);
      res.json({ user: updated });
    } catch (error) {
      console.error('Admin update user error:', error);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid user id.' });
        return;
      }
      const target = store.findUserById(id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (target.role === 'super_admin') {
        res.status(400).json({ error: 'Cannot delete the Super Admin account.' });
        return;
      }
      store.deleteUser(id);
      store.logActivity(req.authUser!.id, `Deleted user ${target.username}`);
      res.json({ ok: true });
    } catch (error) {
      console.error('Admin delete user error:', error);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  app.get('/api/admin/users/:id/analyses', requireAuth, requireAdmin, (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid user id.' });
        return;
      }
      res.json({ analyses: store.listAnalysesForUser(id, 100) });
    } catch (error) {
      console.error('Admin user analyses error:', error);
      res.status(500).json({ error: 'Failed to load user history.' });
    }
  });

  // Membership Plan CRUD
  app.post('/api/admin/plans', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const parsed = createPlanSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      if (store.findMembershipPlanByName(parsed.data.planName)) {
        res.status(409).json({ error: 'A membership plan with that name already exists.' });
        return;
      }
      const plan = store.createMembershipPlan(parsed.data);
      store.logActivity(req.authUser!.id, `Created plan ${plan.planName}`);
      res.status(201).json({ plan, plans: store.listMembershipPlans() });
    } catch (error) {
      console.error('Create plan error:', error);
      res.status(500).json({ error: 'Failed to create membership plan.' });
    }
  });

  app.patch('/api/admin/plans/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid plan id.' });
        return;
      }
      const parsed = updatePlanSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const plan = store.updateMembershipPlan(id, parsed.data);
      if (!plan) {
        res.status(404).json({ error: 'Membership plan not found.' });
        return;
      }
      store.logActivity(req.authUser!.id, `Updated plan ${plan.planName}`);
      res.json({ plan, plans: store.listMembershipPlans() });
    } catch (error) {
      console.error('Update plan error:', error);
      res.status(500).json({ error: 'Failed to update membership plan.' });
    }
  });

  app.delete('/api/admin/plans/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid plan id.' });
        return;
      }
      const ok = store.deleteMembershipPlan(id);
      if (!ok) {
        res.status(404).json({ error: 'Membership plan not found.' });
        return;
      }
      store.logActivity(req.authUser!.id, `Deleted membership plan #${id}`);
      res.json({ ok: true, plans: store.listMembershipPlans() });
    } catch (error) {
      console.error('Delete plan error:', error);
      res.status(500).json({ error: 'Failed to delete membership plan.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const normalizedPartial: Partial<AppSettings> = {
        ...parsed.data,
      };
      if (parsed.data.availableOptions !== undefined) {
        normalizedPartial.availableOptions = parsed.data.availableOptions.map((o) => o.trim().toUpperCase());
      } else {
        delete normalizedPartial.availableOptions;
      }
      const settings = store.updateSettings(normalizedPartial);
      store.logActivity(req.authUser!.id, 'Updated application settings');
      broadcastEvent('settings', settings);
      res.json({ settings });
    } catch (error) {
      console.error('Admin update settings error:', error);
      res.status(500).json({ error: 'Failed to update settings.' });
    }
  });

  app.post('/api/admin/reset-requests/:id/resolve', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid request id.' });
        return;
      }
      const ok = store.resolvePasswordResetRequest(id);
      if (!ok) {
        res.status(404).json({ error: 'Reset request not found.' });
        return;
      }
      store.logActivity(req.authUser!.id, `Resolved reset request #${id}`);
      res.json({ ok: true });
    } catch (error) {
      console.error('Resolve reset request error:', error);
      res.status(500).json({ error: 'Failed to resolve request.' });
    }
  });

  // Safe online SQLite database backup download (Super Admin only)
  app.get('/api/admin/backup', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    let snapshotPath: string | null = null;
    try {
      snapshotPath = await store.createBackupSnapshot();
      store.logActivity(req.authUser!.id, 'Downloaded database backup');
      const downloadName = `crazytime-backup-${new Date().toISOString().slice(0, 10)}.db`;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      const stream = fs.createReadStream(snapshotPath);
      stream.on('close', () => {
        if (snapshotPath && fs.existsSync(snapshotPath)) {
          fs.unlink(snapshotPath, () => {});
        }
      });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).json({ error: 'Backup transfer failed.' });
      });
      stream.pipe(res);
    } catch (error) {
      console.error('Backup error:', error);
      if (snapshotPath && fs.existsSync(snapshotPath)) {
        fs.unlink(snapshotPath, () => {});
      }
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to create SQLite backup.' });
      }
    }
  });

  // --- VITE / STATIC ASSET SERVING ---

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Crazy Time AI Terminal listening on http://0.0.0.0:${port} (SQLite: ${store.dbPath})`);
  });
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
