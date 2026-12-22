import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import {
  ALL_BETTING_OPTIONS,
  type AccountStatus,
  type AdminAnalytics,
  type AnalysisRecord,
  type AppSettings,
  type DailyTrendPoint,
  type GlobalRecommendationRound,
  type MembershipPlan,
  type PasswordResetRequest,
  type PublicBranding,
  type PublicUser,
  type SimulationRecommendation,
  type ThemeMode,
  type UserActivityRecord,
  type UserRole,
} from '../src/types.ts';
import {
  computeOptionFrequencies,
  formatOptionDisplay,
  generateRoundId,
  generateSimulatedRecommendations,
  getStatusLabelForScore,
  isMembershipExpired,
  isValidHexColor,
  isValidHttpUrl,
} from '../src/utils/simulation.ts';

export interface StoredUser {
  id: number;
  username: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  membershipType: string;
  membershipExpiry: string;
  dailyAnalysisLimit: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface StoredSession {
  tokenHash: string;
  userId: number;
  rememberMe: boolean;
  expiresAt: string;
  lastActiveAt: string;
  createdAt: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'Crazy Time AI Terminal',
  appLogoUrl: '',
  primaryColor: '#10F58A',
  secondaryColor: '#8B5CF6',
  themeMode: 'obsidian',
  animationDurationSec: 9,
  refreshIntervalMin: 2,
  availableOptions: [...ALL_BETTING_OPTIONS],
  analysisFeatureEnabled: true,
  globalRecommendationsEnabled: true,
  inactivityTimeoutMin: 30,
};

function resolveConfiguredDataDir(): string {
  const configured = process.env.DATA_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'data');
}

function ensureWritableDirectory(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.accessSync(dir, fs.constants.W_OK);
}

function resolveWritableDataDir(preferredDir: string = resolveConfiguredDataDir()): string {
  const fallbackDir = path.resolve(process.cwd(), 'data');
  try {
    ensureWritableDirectory(preferredDir);
    return preferredDir;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (
      preferredDir !== fallbackDir &&
      (code === 'EACCES' || code === 'EROFS' || code === 'EPERM')
    ) {
      console.log(
        `Using local SQLite directory "${fallbackDir}" for this environment (Render will use "${preferredDir}" once a Persistent Disk is attached).`,
      );
      ensureWritableDirectory(fallbackDir);
      return fallbackDir;
    }
    throw err;
  }
}

export function getDatabaseFilePath(): string {
  return path.join(resolveWritableDataDir(), 'crazytime.db');
}

function startOfUtcDayIso(now: Date = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
  ).toISOString();
}

function buildRecommendations(options: string[], scores: number[]): SimulationRecommendation[] {
  return options.map((rawOption, idx) => {
    const option = rawOption.trim().toUpperCase();
    const simulatedScore = Number(scores[idx] ?? 50);
    return {
      rank: idx + 1,
      option,
      displayOption: formatOptionDisplay(option),
      simulatedScore,
      statusLabel: getStatusLabelForScore(simulatedScore),
    };
  });
}

function resolveEffectiveStatus(user: StoredUser): AccountStatus {
  if (user.accountStatus === 'blocked') return 'blocked';
  if (user.accountStatus === 'inactive') return 'inactive';
  if (user.role !== 'super_admin' && isMembershipExpired(user.membershipExpiry)) {
    return 'expired';
  }
  return 'active';
}

function settingsToEntries(settings: AppSettings): Array<[string, string]> {
  return [
    ['app_name', settings.appName],
    ['app_logo_url', settings.appLogoUrl],
    ['primary_color', settings.primaryColor],
    ['secondary_color', settings.secondaryColor],
    ['theme_mode', settings.themeMode],
    ['animation_duration_sec', String(settings.animationDurationSec)],
    ['refresh_interval_min', String(settings.refreshIntervalMin)],
    ['available_options', JSON.stringify(settings.availableOptions)],
    ['analysis_feature_enabled', String(settings.analysisFeatureEnabled)],
    ['global_recommendations_enabled', String(settings.globalRecommendationsEnabled)],
    ['inactivity_timeout_min', String(settings.inactivityTimeoutMin)],
  ];
}

function mapToSettings(raw: Record<string, string>): AppSettings {
  let availableOptions = [...ALL_BETTING_OPTIONS];
  if (raw.available_options) {
    try {
      const parsed = JSON.parse(raw.available_options);
      if (Array.isArray(parsed)) {
        const filtered = parsed
          .map((v) => (typeof v === 'string' ? v.trim().toUpperCase() : ''))
          .filter((v) => ALL_BETTING_OPTIONS.includes(v));
        if (filtered.length >= 3) availableOptions = Array.from(new Set(filtered));
      }
    } catch {
      // Keep default options
    }
  }

  const num = (val: string | undefined, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const themeCandidate = raw.theme_mode;
  const themeMode: ThemeMode =
    themeCandidate === 'dark' || themeCandidate === 'midnight' || themeCandidate === 'obsidian'
      ? themeCandidate
      : DEFAULT_APP_SETTINGS.themeMode;

  const primaryColor =
    raw.primary_color && isValidHexColor(raw.primary_color)
      ? raw.primary_color.trim()
      : DEFAULT_APP_SETTINGS.primaryColor;
  const secondaryColor =
    raw.secondary_color && isValidHexColor(raw.secondary_color)
      ? raw.secondary_color.trim()
      : DEFAULT_APP_SETTINGS.secondaryColor;
  const appLogoUrl =
    raw.app_logo_url && isValidHttpUrl(raw.app_logo_url) ? raw.app_logo_url.trim() : '';

  return {
    appName: raw.app_name?.trim() || DEFAULT_APP_SETTINGS.appName,
    appLogoUrl,
    primaryColor,
    secondaryColor,
    themeMode,
    animationDurationSec: num(
      raw.animation_duration_sec,
      DEFAULT_APP_SETTINGS.animationDurationSec,
      3,
      20,
    ),
    refreshIntervalMin: num(
      raw.refresh_interval_min,
      DEFAULT_APP_SETTINGS.refreshIntervalMin,
      1,
      120,
    ),
    availableOptions,
    analysisFeatureEnabled: raw.analysis_feature_enabled !== 'false',
    globalRecommendationsEnabled: raw.global_recommendations_enabled !== 'false',
    inactivityTimeoutMin: num(
      raw.inactivity_timeout_min,
      DEFAULT_APP_SETTINGS.inactivityTimeoutMin,
      5,
      240,
    ),
  };
}

export class SqliteStore {
  readonly dbPath: string;
  private db: DatabaseSync;

  constructor(dbPath: string = getDatabaseFilePath()) {
    this.dbPath = dbPath;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
  }

  init(): void {
    // Safe, idempotent migrations — never drops or wipes existing user data
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'super_admin')),
        account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'blocked', 'inactive', 'expired')),
        membership_type TEXT NOT NULL DEFAULT 'FREE',
        membership_expiry TEXT NOT NULL,
        daily_analysis_limit INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL,
        last_login TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_users_status ON users(account_status);
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

      CREATE TABLE IF NOT EXISTS membership_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        plan_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        daily_limit INTEGER NOT NULL DEFAULT 3,
        duration INTEGER NOT NULL DEFAULT 30,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS global_recommendations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        round_id TEXT NOT NULL UNIQUE,
        generated_options TEXT NOT NULL,
        simulated_scores TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'archived'))
      );

      CREATE INDEX IF NOT EXISTS idx_global_recs_status_expires
        ON global_recommendations(status, expires_at DESC);

      CREATE TABLE IF NOT EXISTS round_views (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        round_id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        viewed_at TEXT NOT NULL,
        UNIQUE(round_id, user_id),
        FOREIGN KEY (round_id) REFERENCES global_recommendations(round_id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_round_views_round ON round_views(round_id);

      CREATE TABLE IF NOT EXISTS analysis_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        round_id TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (round_id) REFERENCES global_recommendations(round_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_analysis_history_user_time
        ON analysis_history(user_id, generated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_analysis_history_round
        ON analysis_history(round_id);

      CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        setting_name TEXT NOT NULL UNIQUE,
        setting_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        activity_type TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_user_activity_user_time
        ON user_activity(user_id, timestamp DESC);

      CREATE TABLE IF NOT EXISTS password_reset_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        identifier TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        remember_me INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions(expires_at);
    `);

    const now = new Date().toISOString();

    // Seed default membership plans once (never overwrites admin edits)
    const insertPlan = this.db.prepare(`
      INSERT OR IGNORE INTO membership_plans (plan_name, daily_limit, duration, status, created_at)
      VALUES (?, ?, ?, 'active', ?)
    `);
    insertPlan.run('FREE', 3, 30, now);
    insertPlan.run('PREMIUM', 20, 30, now);
    insertPlan.run('VIP', -1, 30, now); // -1 = Unlimited

    // Seed default app settings once (never overwrites admin edits)
    const insertSetting = this.db.prepare(`
      INSERT OR IGNORE INTO app_settings (setting_name, setting_value, updated_at)
      VALUES (?, ?, ?)
    `);
    for (const [name, value] of settingsToEntries(DEFAULT_APP_SETTINGS)) {
      insertSetting.run(name, value, now);
    }

    // One-time safe migration: move existing default 5-min refresh interval to 2 minutes once
    const migrated2m = this.db
      .prepare(`SELECT setting_value FROM app_settings WHERE setting_name = 'migration_refresh_2min_v1'`)
      .get() as { setting_value: string } | undefined;
    if (!migrated2m) {
      this.db
        .prepare(
          `INSERT INTO app_settings (setting_name, setting_value, updated_at)
           VALUES ('refresh_interval_min', '2', ?)
           ON CONFLICT(setting_name) DO UPDATE SET setting_value = '2', updated_at = excluded.updated_at`,
        )
        .run(now);
      this.db
        .prepare(
          `INSERT OR REPLACE INTO app_settings (setting_name, setting_value, updated_at)
           VALUES ('migration_refresh_2min_v1', 'done', ?)`,
        )
        .run(now);
    }

    // Ensure an active global recommendation round exists (restores existing unexpired round across restarts!)
    this.ensureActiveGlobalRound();
  }

  close(): void {
    this.db.close();
  }

  getOrCreateInternalSecret(generator: () => string): string {
    const existing = this.db
      .prepare(`SELECT setting_value FROM app_settings WHERE setting_name = 'internal_session_secret'`)
      .get() as { setting_value: string } | undefined;
    if (existing?.setting_value && existing.setting_value.length >= 32) {
      return existing.setting_value;
    }
    const created = generator();
    this.db
      .prepare(
        `INSERT OR REPLACE INTO app_settings (setting_name, setting_value, updated_at)
         VALUES ('internal_session_secret', ?, ?)`,
      )
      .run(created, new Date().toISOString());
    return created;
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (error) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if already rolled back
      }
      throw error;
    }
  }

  // --- USERS ---

  private mapUserRow(row: Record<string, unknown>): StoredUser {
    return {
      id: Number(row.id),
      username: String(row.username),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: String(row.role) as UserRole,
      accountStatus: String(row.account_status) as AccountStatus,
      membershipType: String(row.membership_type),
      membershipExpiry: String(row.membership_expiry),
      dailyAnalysisLimit: Number(row.daily_analysis_limit),
      createdAt: String(row.created_at),
      lastLoginAt: row.last_login ? String(row.last_login) : null,
    };
  }

  hasSuperAdmin(): boolean {
    const row = this.db
      .prepare(`SELECT 1 AS ok FROM users WHERE role = 'super_admin' LIMIT 1`)
      .get();
    return Boolean(row);
  }

  findUserByIdentifier(identifier: string): StoredUser | null {
    const key = identifier.trim();
    const row = this.db
      .prepare(`SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1`)
      .get(key, key) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  findUserById(id: number): StoredUser | null {
    const row = this.db
      .prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  private toPublicUser(u: StoredUser): PublicUser {
    const startOfDay = startOfUtcDayIso();
    const todayRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM analysis_history WHERE user_id = ? AND generated_at >= ?`,
      )
      .get(u.id, startOfDay) as { cnt: number };
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM analysis_history WHERE user_id = ?`)
      .get(u.id) as { cnt: number };
    return {
      id: u.id,
      username: u.username,
      email: u.email,
      role: u.role,
      accountStatus: resolveEffectiveStatus(u),
      membershipType: u.membershipType,
      membershipExpiry: u.membershipExpiry,
      dailyAnalysisLimit: u.dailyAnalysisLimit,
      analysesToday: Number(todayRow.cnt),
      totalAnalyses: Number(totalRow.cnt),
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    };
  }

  getPublicUser(id: number): PublicUser | null {
    const u = this.findUserById(id);
    return u ? this.toPublicUser(u) : null;
  }

  listPublicUsers(search?: string, statusFilter?: string): PublicUser[] {
    const rows = this.db
      .prepare(`SELECT * FROM users ORDER BY id DESC`)
      .all() as Array<Record<string, unknown>>;
    let users = rows.map((r) => this.toPublicUser(this.mapUserRow(r)));
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      users = users.filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.membershipType.toLowerCase().includes(q),
      );
    }
    if (statusFilter && statusFilter !== 'all') {
      users = users.filter((u) => u.accountStatus === statusFilter);
    }
    return users;
  }

  createUser(input: {
    username: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    accountStatus: AccountStatus;
    membershipType: string;
    membershipExpiry: string;
    dailyAnalysisLimit: number;
  }): PublicUser {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, account_status, membership_type, membership_expiry, daily_analysis_limit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.username.trim(),
        input.email.trim().toLowerCase(),
        input.passwordHash,
        input.role,
        input.accountStatus,
        input.membershipType.trim().toUpperCase(),
        input.membershipExpiry,
        Math.round(input.dailyAnalysisLimit),
        now,
      );
    const created = this.getPublicUser(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load newly created user.');
    return created;
  }

  updateUser(
    id: number,
    input: {
      username?: string;
      email?: string;
      passwordHash?: string;
      accountStatus?: AccountStatus;
      membershipType?: string;
      membershipExpiry?: string;
      dailyAnalysisLimit?: number;
    },
  ): PublicUser | null {
    const fields: string[] = [];
    const values: Array<string | number> = [];
    if (input.username !== undefined) {
      fields.push('username = ?');
      values.push(input.username.trim());
    }
    if (input.email !== undefined) {
      fields.push('email = ?');
      values.push(input.email.trim().toLowerCase());
    }
    if (input.passwordHash !== undefined) {
      fields.push('password_hash = ?');
      values.push(input.passwordHash);
    }
    if (input.accountStatus !== undefined) {
      fields.push('account_status = ?');
      values.push(input.accountStatus);
    }
    if (input.membershipType !== undefined) {
      fields.push('membership_type = ?');
      values.push(input.membershipType.trim().toUpperCase());
    }
    if (input.membershipExpiry !== undefined) {
      fields.push('membership_expiry = ?');
      values.push(input.membershipExpiry);
    }
    if (input.dailyAnalysisLimit !== undefined) {
      fields.push('daily_analysis_limit = ?');
      values.push(Math.round(input.dailyAnalysisLimit));
    }

    if (fields.length > 0) {
      values.push(id);
      this.db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    }
    return this.getPublicUser(id);
  }

  deleteUser(id: number): boolean {
    const res = this.db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  touchUserLogin(id: number): void {
    this.db.prepare(`UPDATE users SET last_login = ? WHERE id = ?`).run(new Date().toISOString(), id);
  }

  // --- MEMBERSHIP PLANS ---

  private mapPlanRow(row: Record<string, unknown>): MembershipPlan {
    return {
      id: Number(row.id),
      planName: String(row.plan_name),
      dailyLimit: Number(row.daily_limit),
      durationDays: Number(row.duration),
      status: String(row.status) as 'active' | 'inactive',
      createdAt: String(row.created_at),
    };
  }

  listMembershipPlans(): MembershipPlan[] {
    const rows = this.db
      .prepare(`SELECT * FROM membership_plans ORDER BY id ASC`)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapPlanRow(r));
  }

  findMembershipPlanByName(name: string): MembershipPlan | null {
    const row = this.db
      .prepare(`SELECT * FROM membership_plans WHERE plan_name = ? LIMIT 1`)
      .get(name.trim().toUpperCase()) as Record<string, unknown> | undefined;
    return row ? this.mapPlanRow(row) : null;
  }

  createMembershipPlan(input: {
    planName: string;
    dailyLimit: number;
    durationDays: number;
    status: 'active' | 'inactive';
  }): MembershipPlan {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO membership_plans (plan_name, daily_limit, duration, status, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        input.planName.trim().toUpperCase(),
        Math.round(input.dailyLimit),
        Math.max(1, Math.round(input.durationDays)),
        input.status,
        now,
      );
    const row = this.db
      .prepare(`SELECT * FROM membership_plans WHERE id = ?`)
      .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
    return this.mapPlanRow(row);
  }

  updateMembershipPlan(
    id: number,
    input: {
      planName?: string;
      dailyLimit?: number;
      durationDays?: number;
      status?: 'active' | 'inactive';
    },
  ): MembershipPlan | null {
    const current = this.db
      .prepare(`SELECT * FROM membership_plans WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    if (!current) return null;

    const oldName = String(current.plan_name);
    const nextName = input.planName ? input.planName.trim().toUpperCase() : oldName;
    const nextLimit = input.dailyLimit !== undefined ? Math.round(input.dailyLimit) : Number(current.daily_limit);
    const nextDuration =
      input.durationDays !== undefined
        ? Math.max(1, Math.round(input.durationDays))
        : Number(current.duration);
    const nextStatus = input.status ?? (String(current.status) as 'active' | 'inactive');

    this.runInTransaction(() => {
      this.db
        .prepare(
          `UPDATE membership_plans SET plan_name = ?, daily_limit = ?, duration = ?, status = ? WHERE id = ?`,
        )
        .run(nextName, nextLimit, nextDuration, nextStatus, id);

      if (nextName !== oldName) {
        this.db
          .prepare(`UPDATE users SET membership_type = ? WHERE membership_type = ?`)
          .run(nextName, oldName);
      }
      // Keep users assigned to this plan synchronized with the new default daily limit
      this.db
        .prepare(`UPDATE users SET daily_analysis_limit = ? WHERE membership_type = ? AND role != 'super_admin'`)
        .run(nextLimit, nextName);
    });

    const updated = this.db
      .prepare(`SELECT * FROM membership_plans WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return this.mapPlanRow(updated);
  }

  deleteMembershipPlan(id: number): boolean {
    const res = this.db.prepare(`DELETE FROM membership_plans WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  // --- SESSIONS ---

  createSession(tokenHash: string, userId: number, rememberMe: boolean, expiresAt: Date): void {
    const now = new Date().toISOString();
    this.db.prepare(`DELETE FROM user_sessions WHERE expires_at <= ?`).run(now);
    this.db
      .prepare(
        `INSERT INTO user_sessions (token_hash, user_id, remember_me, expires_at, last_active_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(tokenHash, userId, rememberMe ? 1 : 0, expiresAt.toISOString(), now, now);
  }

  findSession(tokenHash: string): StoredSession | null {
    const row = this.db
      .prepare(`SELECT * FROM user_sessions WHERE token_hash = ? LIMIT 1`)
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      tokenHash: String(row.token_hash),
      userId: Number(row.user_id),
      rememberMe: Number(row.remember_me) === 1,
      expiresAt: String(row.expires_at),
      lastActiveAt: String(row.last_active_at),
      createdAt: String(row.created_at),
    };
  }

  touchSession(tokenHash: string): void {
    this.db
      .prepare(`UPDATE user_sessions SET last_active_at = ? WHERE token_hash = ?`)
      .run(new Date().toISOString(), tokenHash);
  }

  extendSession(tokenHash: string, expiresAt: Date): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE user_sessions SET expires_at = ?, last_active_at = ? WHERE token_hash = ?`)
      .run(expiresAt.toISOString(), now, tokenHash);
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare(`DELETE FROM user_sessions WHERE token_hash = ?`).run(tokenHash);
  }

  deleteSessionsForUser(userId: number): void {
    this.db.prepare(`DELETE FROM user_sessions WHERE user_id = ?`).run(userId);
  }

  // --- APP SETTINGS ---

  getSettings(): AppSettings {
    const rows = this.db
      .prepare(`SELECT setting_name, setting_value FROM app_settings`)
      .all() as Array<{ setting_name: string; setting_value: string }>;
    const raw: Record<string, string> = {};
    for (const r of rows) {
      raw[r.setting_name] = r.setting_value;
    }
    return mapToSettings(raw);
  }

  getPublicBranding(): PublicBranding {
    const s = this.getSettings();
    return {
      appName: s.appName,
      appLogoUrl: s.appLogoUrl,
      primaryColor: s.primaryColor,
      secondaryColor: s.secondaryColor,
      themeMode: s.themeMode,
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const cleaned = Object.fromEntries(
      Object.entries(partial).filter(([, value]) => value !== undefined),
    ) as Partial<AppSettings>;
    const merged: AppSettings = { ...current, ...cleaned };
    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO app_settings (setting_name, setting_value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(setting_name) DO UPDATE SET
        setting_value = excluded.setting_value,
        updated_at = excluded.updated_at
    `);
    this.runInTransaction(() => {
      for (const [k, v] of settingsToEntries(merged)) {
        upsert.run(k, v, now);
      }
    });
    return this.getSettings();
  }

  // --- GLOBAL SYNCHRONIZED RECOMMENDATIONS ---

  private mapGlobalRound(row: Record<string, unknown>): GlobalRecommendationRound {
    let options: string[] = [];
    let scores: number[] = [];
    try {
      const parsedOpts = JSON.parse(String(row.generated_options));
      if (Array.isArray(parsedOpts)) options = parsedOpts.map(String);
    } catch {
      options = [];
    }
    try {
      const parsedScores = JSON.parse(String(row.simulated_scores));
      if (Array.isArray(parsedScores)) scores = parsedScores.map(Number);
    } catch {
      scores = [];
    }
    const roundId = String(row.round_id);
    const viewsRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM round_views WHERE round_id = ?`)
      .get(roundId) as { cnt: number };

    return {
      id: Number(row.id),
      roundId,
      generatedOptions: options,
      simulatedScores: scores,
      recommendations: buildRecommendations(options, scores),
      generatedAt: String(row.generated_at),
      expiresAt: String(row.expires_at),
      status: String(row.status) as 'active' | 'expired' | 'archived',
      viewerCount: Number(viewsRow.cnt),
    };
  }

  getActiveGlobalRoundRaw(): GlobalRecommendationRound | null {
    const row = this.db
      .prepare(`SELECT * FROM global_recommendations WHERE status = 'active' ORDER BY id DESC LIMIT 1`)
      .get() as Record<string, unknown> | undefined;
    return row ? this.mapGlobalRound(row) : null;
  }

  /**
   * Returns the current active round if unexpired; otherwise atomically locks
   * SQLite (`BEGIN IMMEDIATE`) to create ONE new global round for all users.
   * Restoring on restart NEVER overwrites an unexpired active round.
   */
  ensureActiveGlobalRound(): { round: GlobalRecommendationRound; created: boolean } {
    return this.runInTransaction(() => {
      const now = new Date();
      const nowIso = now.toISOString();
      const existingRow = this.db
        .prepare(
          `SELECT * FROM global_recommendations WHERE status = 'active' ORDER BY id DESC LIMIT 1`,
        )
        .get() as Record<string, unknown> | undefined;

      if (existingRow) {
        const expiresAtMs = new Date(String(existingRow.expires_at)).getTime();
        if (Number.isFinite(expiresAtMs) && expiresAtMs > now.getTime()) {
          return { round: this.mapGlobalRound(existingRow), created: false };
        }
        // Mark expired before creating replacement
        this.db
          .prepare(`UPDATE global_recommendations SET status = 'expired' WHERE status = 'active'`)
          .run();
      }

      const settings = this.getSettings();
      const round = this.insertNewGlobalRoundUnlocked(settings, now, nowIso);
      return { round, created: true };
    });
  }

  forceGenerateGlobalRound(override?: {
    options: string[];
    scores: number[];
  }): GlobalRecommendationRound {
    return this.runInTransaction(() => {
      const now = new Date();
      const nowIso = now.toISOString();
      this.db
        .prepare(`UPDATE global_recommendations SET status = 'archived' WHERE status = 'active'`)
        .run();
      const settings = this.getSettings();
      return this.insertNewGlobalRoundUnlocked(settings, now, nowIso, override);
    });
  }

  private insertNewGlobalRoundUnlocked(
    settings: AppSettings,
    now: Date,
    nowIso: string,
    override?: { options: string[]; scores: number[] },
  ): GlobalRecommendationRound {
    const seqRow = this.db
      .prepare(`SELECT COALESCE(MAX(id), 0) AS max_id FROM global_recommendations`)
      .get() as { max_id: number };
    const nextSeq = Number(seqRow.max_id) + 1;
    const roundId = generateRoundId(nextSeq, now);

    let options: string[];
    let scores: number[];
    if (override && override.options.length === 3 && override.scores.length === 3) {
      options = override.options.map((o) => o.trim().toUpperCase());
      scores = override.scores.map((s) => Math.max(1, Math.min(99, Math.round(Number(s)))));
    } else {
      const recs = generateSimulatedRecommendations(settings.availableOptions);
      options = recs.map((r) => r.option);
      scores = recs.map((r) => r.simulatedScore);
    }
    const expiresAt = new Date(now.getTime() + settings.refreshIntervalMin * 60 * 1000).toISOString();

    const res = this.db
      .prepare(
        `INSERT INTO global_recommendations (round_id, generated_options, simulated_scores, generated_at, expires_at, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
      )
      .run(roundId, JSON.stringify(options), JSON.stringify(scores), nowIso, expiresAt);

    const createdRow = this.db
      .prepare(`SELECT * FROM global_recommendations WHERE id = ?`)
      .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
    return this.mapGlobalRound(createdRow);
  }

  recordRoundView(roundId: string, userId: number): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO round_views (round_id, user_id, viewed_at) VALUES (?, ?, ?)`,
      )
      .run(roundId, userId, new Date().toISOString());
  }

  listGlobalRecommendations(limit = 50): GlobalRecommendationRound[] {
    const rows = this.db
      .prepare(`SELECT * FROM global_recommendations ORDER BY id DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapGlobalRound(r));
  }

  // --- ANALYSIS HISTORY (LINKED TO GLOBAL ROUND) ---

  countAnalysesTodayForUser(userId: number): number {
    const startOfDay = startOfUtcDayIso();
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM analysis_history WHERE user_id = ? AND generated_at >= ?`,
      )
      .get(userId, startOfDay) as { cnt: number };
    return Number(row.cnt);
  }

  recordUserAnalysis(userId: number, round: GlobalRecommendationRound): AnalysisRecord {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO analysis_history (user_id, round_id, generated_at) VALUES (?, ?, ?)`,
      )
      .run(userId, round.roundId, now);
    this.recordRoundView(round.roundId, userId);
    const u = this.findUserById(userId);
    return {
      id: Number(res.lastInsertRowid),
      userId,
      username: u?.username,
      roundId: round.roundId,
      generatedOptions: round.generatedOptions,
      simulatedScores: round.simulatedScores,
      recommendations: round.recommendations,
      generatedAt: now,
    };
  }

  private mapAnalysisJoinedRow(row: Record<string, unknown>): AnalysisRecord {
    let options: string[] = [];
    let scores: number[] = [];
    try {
      const pOpts = JSON.parse(String(row.generated_options));
      if (Array.isArray(pOpts)) options = pOpts.map(String);
    } catch {
      options = [];
    }
    try {
      const pScores = JSON.parse(String(row.simulated_scores));
      if (Array.isArray(pScores)) scores = pScores.map(Number);
    } catch {
      scores = [];
    }
    return {
      id: Number(row.id),
      userId: Number(row.user_id),
      username: row.username ? String(row.username) : 'Removed User',
      roundId: String(row.round_id),
      generatedOptions: options,
      simulatedScores: scores,
      recommendations: buildRecommendations(options, scores),
      generatedAt: String(row.generated_at),
    };
  }

  listAnalysesForUser(userId: number, limit = 25): AnalysisRecord[] {
    const rows = this.db
      .prepare(
        `SELECT a.id, a.user_id, a.round_id, a.generated_at, u.username,
                g.generated_options, g.simulated_scores
         FROM analysis_history a
         JOIN users u ON u.id = a.user_id
         JOIN global_recommendations g ON g.round_id = a.round_id
         WHERE a.user_id = ?
         ORDER BY a.id DESC
         LIMIT ?`,
      )
      .all(userId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAnalysisJoinedRow(r));
  }

  listAllAnalyses(limit = 60): AnalysisRecord[] {
    const rows = this.db
      .prepare(
        `SELECT a.id, a.user_id, a.round_id, a.generated_at, u.username,
                g.generated_options, g.simulated_scores
         FROM analysis_history a
         LEFT JOIN users u ON u.id = a.user_id
         JOIN global_recommendations g ON g.round_id = a.round_id
         ORDER BY a.id DESC
         LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAnalysisJoinedRow(r));
  }

  // --- ACTIVITY & RESET REQUESTS ---

  logActivity(userId: number, activityType: string): void {
    this.db
      .prepare(`INSERT INTO user_activity (user_id, activity_type, timestamp) VALUES (?, ?, ?)`)
      .run(userId, activityType, new Date().toISOString());
    // Trim very old activity rows to keep DB lean
    this.db
      .prepare(
        `DELETE FROM user_activity WHERE id NOT IN (
           SELECT id FROM user_activity ORDER BY id DESC LIMIT 2000
         )`,
      )
      .run();
  }

  listActivities(limit = 50): UserActivityRecord[] {
    const rows = this.db
      .prepare(
        `SELECT act.id, act.user_id, act.activity_type, act.timestamp, u.username
         FROM user_activity act
         LEFT JOIN users u ON u.id = act.user_id
         ORDER BY act.id DESC
         LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      userId: Number(r.user_id),
      username: r.username ? String(r.username) : 'Removed User',
      activityType: String(r.activity_type),
      timestamp: String(r.timestamp),
    }));
  }

  createPasswordResetRequest(identifier: string): PasswordResetRequest {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(`INSERT INTO password_reset_requests (identifier, status, created_at) VALUES (?, 'pending', ?)`)
      .run(identifier.trim(), now);
    return {
      id: Number(res.lastInsertRowid),
      identifier: identifier.trim(),
      status: 'pending',
      createdAt: now,
    };
  }

  listPasswordResetRequests(): PasswordResetRequest[] {
    const rows = this.db
      .prepare(`SELECT * FROM password_reset_requests ORDER BY id DESC LIMIT 100`)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: Number(r.id),
      identifier: String(r.identifier),
      status: String(r.status) as 'pending' | 'resolved',
      createdAt: String(r.created_at),
    }));
  }

  resolvePasswordResetRequest(id: number): boolean {
    const res = this.db
      .prepare(`UPDATE password_reset_requests SET status = 'resolved' WHERE id = ?`)
      .run(id);
    return Number(res.changes) > 0;
  }

  // --- ANALYTICS ---

  getAnalytics(): AdminAnalytics {
    const users = this.listPublicUsers();
    let activeUsers = 0;
    let expiredAccounts = 0;
    let blockedAccounts = 0;

    for (const u of users) {
      if (u.accountStatus === 'active') activeUsers += 1;
      else if (u.accountStatus === 'expired') expiredAccounts += 1;
      else if (u.accountStatus === 'blocked') blockedAccounts += 1;
    }

    const startOfDay = startOfUtcDayIso();
    const dauRow = this.db
      .prepare(`SELECT COUNT(DISTINCT user_id) AS cnt FROM user_activity WHERE timestamp >= ?`)
      .get(startOfDay) as { cnt: number };
    const totalAnalysesRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM analysis_history`)
      .get() as { cnt: number };

    const recRows = this.db
      .prepare(`SELECT generated_options FROM global_recommendations ORDER BY id DESC LIMIT 500`)
      .all() as Array<{ generated_options: string }>;
    const optionsList: string[][] = [];
    for (const r of recRows) {
      try {
        const parsed = JSON.parse(r.generated_options);
        if (Array.isArray(parsed)) optionsList.push(parsed.map(String));
      } catch {
        // Ignore malformed
      }
    }

    // Build 7-day trend
    const dailyTrend: DailyTrendPoint[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const dayStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i, 0, 0, 0, 0),
      );
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      const startIso = dayStart.toISOString();
      const endIso = dayEnd.toISOString();

      const aRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM analysis_history WHERE generated_at >= ? AND generated_at < ?`,
        )
        .get(startIso, endIso) as { cnt: number };
      const uRow = this.db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) AS cnt FROM user_activity WHERE timestamp >= ? AND timestamp < ?`,
        )
        .get(startIso, endIso) as { cnt: number };

      dailyTrend.push({
        date: dayStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        analyses: Number(aRow.cnt),
        activeUsers: Number(uRow.cnt),
      });
    }

    const currentRound = this.ensureActiveGlobalRound().round;

    return {
      totalUsers: users.length,
      activeUsers,
      expiredAccounts,
      blockedAccounts,
      dailyActiveUsers: Number(dauRow.cnt),
      totalAnalyses: Number(totalAnalysesRow.cnt),
      currentRound,
      optionFrequencies: computeOptionFrequencies(optionsList),
      dailyTrend,
    };
  }

  // --- SAFE ONLINE BACKUP ---

  async createBackupSnapshot(): Promise<string> {
    const backupDir = path.join(path.dirname(this.dbPath), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const destPath = path.join(backupDir, `crazytime-backup-${stamp}.db`);
    await sqliteBackup(this.db, destPath);
    return destPath;
  }
}
