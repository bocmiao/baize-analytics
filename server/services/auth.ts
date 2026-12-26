import type { FastifyReply, FastifyRequest } from 'fastify';
import type { BaizeDatabase } from '../db/database.js';
import type { AppConfig } from '../config.js';
import type { Site, SiteConfig, UserProfile, UserRole } from '../../shared/types.js';
import { hashPassword, newId, newToken, sha256Hex, verifyPassword } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../utils/errors.js';

export const SESSION_COOKIE = 'baize_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  is_admin: number;
  created_at: number;
}

export interface SiteRow {
  id: string;
  name: string;
  domain: string;
  timezone: string;
  privacy_mode: 'standard' | 'cookieless';
  retention_days: number;
  salt_secret: string;
  tags_json: string;
  config_json: string;
  last_event_at: number | null;
  created_at: number;
}

export function defaultSiteConfig(partial?: Partial<SiteConfig>): SiteConfig {
  return {
    allowedHosts: partial?.allowedHosts ?? [],
    excludedIps: partial?.excludedIps ?? [],
    consentRequired: partial?.consentRequired ?? false,
    vitalsEnabled: partial?.vitalsEnabled ?? true,
    sessionTimeoutMinutes: partial?.sessionTimeoutMinutes ?? 30,
    aiReferrerHosts: partial?.aiReferrerHosts ?? [],
    isDemo: partial?.isDemo ?? false,
  };
}

export function mapSiteRow(row: SiteRow, role: UserRole = 'owner'): Site {
  let tags: string[] = [];
  let rawConfig: Partial<SiteConfig> = {};
  try {
    tags = JSON.parse(row.tags_json || '[]') as string[];
  } catch {}
  try {
    rawConfig = JSON.parse(row.config_json || '{}') as Partial<SiteConfig>;
  } catch {}

  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    timezone: row.timezone,
    privacyMode: row.privacy_mode,
    retentionDays: row.retention_days,
    tags: Array.isArray(tags) ? tags : [],
    config: defaultSiteConfig(rawConfig),
    role,
    createdAt: new Date(row.created_at).toISOString(),
    lastEventAt: row.last_event_at ? new Date(row.last_event_at).toISOString() : null,
  };
}

export class AuthService {
  constructor(
    private readonly db: BaizeDatabase,
    private readonly config: AppConfig,
  ) {}

  isSetupRequired(): boolean {
    const row = this.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM users');
    return (row?.count ?? 0) === 0;
  }

  async setupFirstAdmin(input: {
    name: string;
    email: string;
    password: string;
    setupToken?: string;
  }): Promise<{ user: UserProfile; sessionToken: string }> {
    if (!this.isSetupRequired()) {
      throw conflict('管理员账号已初始化，请直接登录', 'SETUP_ALREADY_COMPLETED');
    }
    if (this.config.setupToken && input.setupToken !== this.config.setupToken) {
      throw forbidden('初始化保护口令不正确', 'INVALID_SETUP_TOKEN');
    }
    if (input.password.length < 8) {
      throw badRequest('密码长度至少需要 8 位');
    }

    const email = input.email.trim().toLowerCase();
    const id = newId();
    const now = Date.now();
    const passwordHash = await hashPassword(input.password);
    const sessionToken = newToken(32);

    this.db.transaction(() => {
      const existing = this.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM users');
      if ((existing?.count ?? 0) > 0) {
        throw conflict('管理员账号已初始化', 'SETUP_ALREADY_COMPLETED');
      }
      this.db.run(
        'INSERT INTO users(id, email, name, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, 1, ?)',
        id,
        email,
        input.name.trim(),
        passwordHash,
        now,
      );
      this.db.run(
        'INSERT INTO auth_sessions(token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
        sha256Hex(sessionToken),
        id,
        now + SESSION_TTL_MS,
        now,
      );
    });

    return {
      user: {
        id,
        email,
        name: input.name.trim(),
        isAdmin: true,
        createdAt: new Date(now).toISOString(),
      },
      sessionToken,
    };
  }

  async login(emailInput: string, password: string): Promise<{ user: UserProfile; sessionToken: string }> {
    const identifier = emailInput.trim().toLowerCase();
    const row = this.db.get<UserRow>(
      'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(name) = ? ORDER BY is_admin DESC, created_at ASC LIMIT 1',
      identifier,
      identifier,
    );
    const dummyHash = 'scrypt:00000000000000000000000000000000:' + '00'.repeat(64);
    const valid = await verifyPassword(password, row?.password_hash ?? dummyHash);
    if (!row || !valid) {
      throw unauthorized('账号或密码错误', 'INVALID_CREDENTIALS');
    }

    const sessionToken = newToken(32);
    const now = Date.now();
    this.db.run(
      'INSERT INTO auth_sessions(token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      sha256Hex(sessionToken),
      row.id,
      now + SESSION_TTL_MS,
      now,
    );

    return {
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        isAdmin: Boolean(row.is_admin),
        createdAt: new Date(row.created_at).toISOString(),
      },
      sessionToken,
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 8) {
      throw badRequest('新密码长度至少需要 8 位');
    }
    const row = this.db.get<UserRow>('SELECT * FROM users WHERE id = ?', userId);
    if (!row) throw unauthorized('用户不存在');
    const valid = await verifyPassword(currentPassword, row.password_hash);
    if (!valid) throw badRequest('当前密码不正确', 'INVALID_PASSWORD');
    const nextHash = await hashPassword(newPassword);
    this.db.run('UPDATE users SET password_hash = ? WHERE id = ?', nextHash, userId);
  }

  logout(sessionToken?: string) {
    if (!sessionToken) return;
    this.db.run('DELETE FROM auth_sessions WHERE token_hash = ?', sha256Hex(sessionToken));
  }

  setSessionCookie(req: FastifyRequest, reply: FastifyReply, sessionToken: string) {
    const fwdProto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
    const isHttps = req.protocol === 'https' || fwdProto === 'https';
    reply.setCookie(SESSION_COOKIE, sessionToken, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
  }

  clearSessionCookie(reply: FastifyReply) {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  getRequestUser(req: FastifyRequest): UserProfile {
    const cookieToken = req.cookies?.[SESSION_COOKIE];
    if (cookieToken) {
      const row = this.db.get<UserRow & { expires_at: number }>(
        `SELECT u.*, s.expires_at FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
        sha256Hex(cookieToken),
      );
      if (row && row.expires_at > Date.now()) {
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          isAdmin: Boolean(row.is_admin),
          createdAt: new Date(row.created_at).toISOString(),
        };
      }
    }
    throw unauthorized('登录状态已失效，请重新登录');
  }

  authorizeSite(
    req: FastifyRequest,
    siteId: string,
    minPermission: 'read' | 'write' | 'admin' = 'read',
  ): { user: UserProfile; siteRow: SiteRow; site: Site; role: UserRole } {
    const siteRow = this.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', siteId);
    if (!siteRow) throw notFound('站点不存在', 'SITE_NOT_FOUND');

    // Support Bearer API Token for read endpoints
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const rawToken = authHeader.slice(7).trim();
      const tokenRow = this.db.get<{ id: string; site_id: string; scopes_json: string }>(
        'SELECT id, site_id, scopes_json FROM api_tokens WHERE token_hash = ?',
        sha256Hex(rawToken),
      );
      if (!tokenRow || tokenRow.site_id !== siteId) {
        throw unauthorized('无效的 API 密钥', 'INVALID_API_TOKEN');
      }
      const scopes = JSON.parse(tokenRow.scopes_json || '["read"]') as string[];
      if (minPermission === 'admin' && !scopes.includes('admin')) {
        throw forbidden('该 API 密钥无管理权限');
      }
      if (minPermission === 'write' && !scopes.includes('write') && !scopes.includes('admin')) {
        throw forbidden('该 API 密钥无写入权限');
      }
      this.db.run('UPDATE api_tokens SET last_used_at = ? WHERE id = ?', Date.now(), tokenRow.id);
      const apiRole: UserRole = scopes.includes('admin') ? 'admin' : scopes.includes('write') ? 'analyst' : 'viewer';
      return {
        user: { id: `token:${tokenRow.id}`, email: 'api-token@baize', name: 'API Token', isAdmin: false, createdAt: new Date().toISOString() },
        siteRow,
        site: mapSiteRow(siteRow, apiRole),
        role: apiRole,
      };
    }

    const user = this.getRequestUser(req);
    const member = this.db.get<{ role: UserRole }>(
      'SELECT role FROM site_members WHERE site_id = ? AND user_id = ?',
      siteId,
      user.id,
    );

    if (user.isAdmin) {
      const role: UserRole = member?.role ?? 'owner';
      return { user, siteRow, site: mapSiteRow(siteRow, role), role };
    }

    if (!member) {
      throw forbidden('无权访问此站点');
    }

    const levelMap: Record<UserRole, number> = { viewer: 1, analyst: 2, admin: 3, owner: 4 };
    const reqLevel = minPermission === 'read' ? 1 : minPermission === 'write' ? 2 : 3;
    if (levelMap[member.role] < reqLevel) {
      throw forbidden('当前成员角色权限不足');
    }

    return { user, siteRow, site: mapSiteRow(siteRow, member.role), role: member.role };
  }

  audit(siteId: string | null, user: Pick<UserProfile, 'id' | 'email'>, action: string, detail: Record<string, unknown> = {}) {
    this.db.run(
      'INSERT INTO audit_logs(id, site_id, actor_id, actor_email, action, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      newId(),
      siteId,
      user.id,
      user.email,
      action,
      JSON.stringify(detail),
      Date.now(),
    );
  }
}
