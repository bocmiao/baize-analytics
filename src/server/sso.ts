import { requireAdminSession } from './auth.js';
import { ExternalError } from './external-errors.js';
import type { FastifyInstance } from 'fastify';
import '@fastify/cookie';
import type { AppContext } from './context.js';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import ipaddr from 'ipaddr.js';
import { hashToken } from './security.js';
import { publicAddress, safeFetch, type Transport } from './outbound.js';
import { sealSecret, unsealSecret } from './keyring.js';

export type OidcIdentityClaim = 'auto' | 'sub' | 'email';

export interface OidcSettings {
  provider: 'oidc';
  displayName: string;
  clientId: string;
  authorizationUrl: string;
  tokenUrl: string;
  userinfoUrl: string | null;
  issuer: string | null;
  scopes: string[];
  identityClaim: OidcIdentityClaim;
  enabled: boolean;
}

const LOCAL_HOST_PATTERNS = [/^localhost$/i, /\.localhost$/i, /\.local$/i, /\.internal$/i];

/**
 * Validate OIDC provider endpoint / issuer URLs against HTTPS & SSRF rules.
 * Must be https:// without credentials or fragment, and must not target loopback,
 * link-local, private RFC1918/ULA, or cloud-metadata literal IP ranges.
 */
export function validateOidcUrl(raw: string, options: { allowQuery?: boolean } = {}): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ExternalError('outbound_url_unsafe');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new ExternalError('outbound_url_unsafe');
  }
  if (options.allowQuery === false && url.search) {
    throw new ExternalError('outbound_url_unsafe');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || LOCAL_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new ExternalError('outbound_destination_blocked');
  }
  if (ipaddr.isValid(host) && !publicAddress(host)) {
    throw new ExternalError('outbound_destination_blocked');
  }
  return url.href;
}

export function createPkceVerifier(): string {
  return randomBytes(32).toString('base64url');
}

export function createPkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

export function buildOidcAuthorizationUrl(input: {
  authorizationUrl: string;
  clientId: string;
  redirectUri: string;
  scopes: readonly string[];
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL(validateOidcUrl(input.authorizationUrl));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('scope', input.scopes.join(' '));
  url.searchParams.set('state', input.state);
  url.searchParams.set('nonce', input.nonce);
  url.searchParams.set('code_challenge', input.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.href;
}

const normalizeIssuer = (iss: string) => iss.trim().replace(/\/+$/, '');

/**
 * Extract and validate back-channel ID Token claims received directly over TLS from tokenUrl.
 * Enforces audience, optional issuer, expiration (with 60s skew), and browser-bound nonce.
 */
export function extractIdTokenIdentity(
  idToken: string,
  expected: { clientId: string; issuer?: string | null; nonce: string; nowSec?: number },
): { sub?: string; email?: string } {
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) {
    throw new ExternalError('external_response_invalid');
  }
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new ExternalError('external_response_invalid');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ExternalError('external_response_invalid');
  }

  const aud = payload.aud;
  const audList = typeof aud === 'string' ? [aud] : Array.isArray(aud) ? aud.filter((v): v is string => typeof v === 'string') : [];
  if (!audList.includes(expected.clientId)) {
    throw new ExternalError('sso_identity_denied');
  }

  if (expected.issuer) {
    if (typeof payload.iss !== 'string' || normalizeIssuer(payload.iss) !== normalizeIssuer(expected.issuer)) {
      throw new ExternalError('sso_identity_denied');
    }
  }

  const nowSec = expected.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp + 60 <= nowSec) {
    throw new ExternalError('sso_identity_denied');
  }

  if (payload.nonce !== undefined && payload.nonce !== expected.nonce) {
    throw new ExternalError('oauth_state_invalid');
  }

  const sub = typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : undefined;
  const emailVerified = payload.email_verified;
  const email =
    emailVerified !== false && typeof payload.email === 'string' && payload.email.includes('@')
      ? payload.email.trim().toLowerCase()
      : undefined;
  return { sub, email };
}

export function extractUserinfoIdentity(raw: unknown): { sub?: string; email?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ExternalError('external_response_invalid');
  }
  const obj = raw as Record<string, unknown>;
  const rawSub = obj.sub ?? obj.id ?? obj.login;
  const sub =
    typeof rawSub === 'string' && rawSub.trim()
      ? rawSub.trim()
      : typeof rawSub === 'number' && Number.isFinite(rawSub)
        ? String(rawSub)
        : undefined;
  const emailVerified = obj.email_verified;
  const email =
    emailVerified !== false && typeof obj.email === 'string' && obj.email.includes('@')
      ? obj.email.trim().toLowerCase()
      : undefined;
  return { sub, email };
}

export function selectIdentityCandidates(
  mode: OidcIdentityClaim,
  idClaims: { sub?: string; email?: string },
  userinfoClaims: { sub?: string; email?: string },
): string[] {
  if (idClaims.sub && userinfoClaims.sub && idClaims.sub !== userinfoClaims.sub) {
    throw new ExternalError('sso_identity_denied');
  }
  const sub = userinfoClaims.sub ?? idClaims.sub;
  const email = userinfoClaims.email ?? idClaims.email;
  if (mode === 'sub') return sub ? [sub] : [];
  if (mode === 'email') return email ? [email] : [];
  const out: string[] = [];
  if (sub) out.push(sub);
  if (email && !out.includes(email)) out.push(email);
  return out;
}

const oidcBodySchema = z.object({
  displayName: z.string().trim().min(1).max(64).optional(),
  clientId: z.string().trim().min(1).max(200),
  clientSecret: z.string().min(1).max(2000).optional(),
  authorizationUrl: z.string().trim().min(1).max(1000),
  tokenUrl: z.string().trim().min(1).max(1000),
  userinfoUrl: z.string().trim().min(1).max(1000).nullable().optional(),
  issuer: z.string().trim().min(1).max(1000).nullable().optional(),
  scopes: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional(),
  identityClaim: z.enum(['auto', 'sub', 'email']).optional(),
  enabled: z.boolean(),
  mappings: z.array(z.object({ externalId: z.string().trim().min(1).max(320), userId: z.string().uuid() })).max(1000),
}).strict();

function normalizeScopes(scopes?: readonly string[]): string[] {
  const base = scopes?.length ? [...scopes] : ['openid', 'profile', 'email'];
  if (!base.includes('openid')) base.unshift('openid');
  return [...new Set(base)];
}

export async function registerSSO(app: FastifyInstance, ctx: AppContext, transport: Transport = safeFetch) {
  async function wecomSettings() {
    const row = (await ctx.pool.query('SELECT * FROM sso_config WHERE id=true')).rows[0];
    if (!row || !row.settings.enabled) throw new ExternalError('sso_not_configured');
    return { ...row, secret: unsealSecret(row.encrypted, ctx.config) };
  }

  async function oidcSettings(): Promise<{ settings: OidcSettings; clientSecret: string }> {
    const row = (await ctx.pool.query("SELECT encrypted,settings FROM instance_settings WHERE name='sso_oidc'")).rows[0];
    if (!row || !row.settings?.enabled) throw new ExternalError('sso_not_configured');
    const parsed = JSON.parse(unsealSecret(row.encrypted, ctx.config)) as { clientSecret?: string };
    if (!parsed.clientSecret) throw new ExternalError('sso_not_configured');
    return { settings: row.settings as OidcSettings, clientSecret: parsed.clientSecret };
  }

  app.get('/api/sso', async () => {
    const wecom = !!(await ctx.pool.query("SELECT 1 FROM sso_config WHERE id=true AND settings->>'enabled'='true'")).rowCount;
    const oidcRow = (await ctx.pool.query("SELECT settings FROM instance_settings WHERE name='sso_oidc'")).rows[0];
    const oidc = Boolean(oidcRow?.settings?.enabled === true);
    return {
      wecom,
      oidc,
      oidcDisplayName: oidc ? String(oidcRow?.settings?.displayName ?? 'OIDC') : null,
    };
  });

  // ---------------- WeCom SSO ----------------
  app.put('/api/admin/sso/wecom', async (req) => {
    const user = await requireAdminSession(ctx, req);
    const b = z.object({
      corpId: z.string().min(1).max(100),
      agentId: z.string().regex(/^\d+$/),
      secret: z.string().min(1).max(2000),
      enabled: z.boolean(),
      mappings: z.array(z.object({ externalId: z.string().min(1).max(200), userId: z.string().uuid() })).max(1000),
    }).strict().parse(req.body);
    const client = await ctx.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO sso_config(id,encrypted,settings) VALUES(true,$1,$2) ON CONFLICT(id) DO UPDATE SET encrypted=excluded.encrypted,settings=excluded.settings,updated_at=now()',
        [sealSecret(b.secret, ctx.config), { corpId: b.corpId, agentId: b.agentId, enabled: b.enabled }],
      );
      await client.query("DELETE FROM sso_mappings WHERE provider='wecom'");
      for (const m of b.mappings) {
        await client.query("INSERT INTO sso_mappings(provider,external_id,user_id) VALUES('wecom',$1,$2)", [m.externalId, m.userId]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    await ctx.audit(user.id, null, 'sso.configure', { provider: 'wecom', mappingCount: b.mappings.length });
    return { saved: true };
  });

  app.get('/api/admin/sso/wecom', async (req) => {
    await requireAdminSession(ctx, req);
    const row = (await ctx.pool.query('SELECT settings,updated_at FROM sso_config WHERE id=true')).rows[0];
    return {
      config: row ?? null,
      mappings: (await ctx.pool.query("SELECT external_id,user_id FROM sso_mappings WHERE provider='wecom'")).rows,
    };
  });

  app.get('/api/sso/wecom/start', async (_req, reply) => {
    const c = await wecomSettings();
    if (!ctx.config.publicUrl.startsWith('https://')) throw new ExternalError('sso_not_configured');
    const state = randomBytes(32).toString('base64url');
    const binding = randomBytes(32).toString('base64url');
    await ctx.pool.query('DELETE FROM sso_states WHERE expires_at<now()');
    await ctx.pool.query("INSERT INTO sso_states VALUES($1,$2,now()+interval '10 minutes')", [hashToken(state), hashToken(binding)]);
    reply.setCookie('baize_sso', binding, { path: '/api/sso/wecom', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600 });
    const params = new URLSearchParams({
      appid: c.settings.corpId,
      agentid: c.settings.agentId,
      redirect_uri: new URL('/api/sso/wecom/callback', ctx.config.publicUrl).href,
      state,
    });
    return { url: `https://open.work.weixin.qq.com/wwopen/sso/qrConnect?${params}` };
  });

  app.get('/api/sso/wecom/callback', async (req, reply) => {
    const q = z.object({ code: z.string().min(1).max(2000), state: z.string().min(20).max(200) }).parse(req.query);
    const state = await ctx.pool.query(
      'DELETE FROM sso_states WHERE state_hash=$1 AND binding_hash=$2 AND expires_at>now() RETURNING state_hash',
      [hashToken(q.state), hashToken(req.cookies.baize_sso ?? '')],
    );
    if (!state.rowCount) throw new ExternalError('oauth_state_invalid');
    reply.clearCookie('baize_sso', { path: '/api/sso/wecom' });
    const c = await wecomSettings();
    const tokenUrl = new URL('https://qyapi.weixin.qq.com/cgi-bin/gettoken');
    tokenUrl.search = new URLSearchParams({ corpid: c.settings.corpId, corpsecret: c.secret }).toString();
    const response = await transport(tokenUrl.href);
    if (response.status !== 200) throw new ExternalError('external_provider_failed');
    const token = JSON.parse(response.text);
    if (token.errcode || !token.access_token) throw new ExternalError('external_response_invalid');
    const identityUrl = new URL('https://qyapi.weixin.qq.com/cgi-bin/auth/getuserinfo');
    identityUrl.search = new URLSearchParams({ access_token: token.access_token, code: q.code }).toString();
    const identityResponse = await transport(identityUrl.href);
    if (identityResponse.status !== 200) throw new ExternalError('external_provider_failed');
    const identity = JSON.parse(identityResponse.text);
    if (identity.errcode || !identity.UserId) throw new ExternalError('sso_identity_denied');
    const mapped = (
      await ctx.pool.query(
        "SELECT u.id,u.email,u.name,u.is_admin FROM sso_mappings m JOIN users u ON u.id=m.user_id WHERE m.provider='wecom' AND m.external_id=$1",
        [identity.UserId],
      )
    ).rows[0];
    if (!mapped) throw new ExternalError('sso_identity_denied');
    const session = randomBytes(32).toString('hex');
    await ctx.pool.query("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')", [
      hashToken(session),
      mapped.id,
    ]);
    reply.setCookie('baize_session', session, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 604800 });
    await ctx.audit(mapped.id, null, 'sso.login', { provider: 'wecom' });
    return { user: mapped };
  });

  // ---------------- Generic OpenID Connect (OIDC + PKCE S256) SSO ----------------
  app.put('/api/admin/sso/oidc', async (req) => {
    const user = await requireAdminSession(ctx, req);
    const b = oidcBodySchema.parse(req.body);
    const authorizationUrl = validateOidcUrl(b.authorizationUrl);
    const tokenUrl = validateOidcUrl(b.tokenUrl);
    const userinfoUrl = b.userinfoUrl ? validateOidcUrl(b.userinfoUrl) : null;
    const issuer = b.issuer ? validateOidcUrl(b.issuer, { allowQuery: false }).replace(/\/+$/, '') : null;
    const settingsPayload: OidcSettings = {
      provider: 'oidc',
      displayName: b.displayName ?? 'OIDC',
      clientId: b.clientId,
      authorizationUrl,
      tokenUrl,
      userinfoUrl,
      issuer,
      scopes: normalizeScopes(b.scopes),
      identityClaim: b.identityClaim ?? 'auto',
      enabled: b.enabled,
    };

    const client = await ctx.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = (await client.query("SELECT encrypted FROM instance_settings WHERE name='sso_oidc' FOR UPDATE")).rows[0];
      const previousSecret = existing
        ? (JSON.parse(unsealSecret(existing.encrypted, ctx.config)) as { clientSecret?: string }).clientSecret
        : undefined;
      const clientSecret = b.clientSecret ?? previousSecret;
      if (!clientSecret) throw new ExternalError('connector_secret_required');

      await client.query(
        "INSERT INTO instance_settings(name,encrypted,settings) VALUES('sso_oidc',$1,$2) ON CONFLICT(name) DO UPDATE SET encrypted=excluded.encrypted,settings=excluded.settings,updated_at=now()",
        [sealSecret(JSON.stringify({ clientSecret }), ctx.config), settingsPayload],
      );
      await client.query("DELETE FROM sso_mappings WHERE provider='oidc'");
      for (const m of b.mappings) {
        const externalId = m.externalId.includes('@') ? m.externalId.toLowerCase() : m.externalId;
        await client.query("INSERT INTO sso_mappings(provider,external_id,user_id) VALUES('oidc',$1,$2)", [externalId, m.userId]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    await ctx.audit(user.id, null, 'sso.configure', { provider: 'oidc', mappingCount: b.mappings.length });
    return { saved: true };
  });

  app.get('/api/admin/sso/oidc', async (req) => {
    await requireAdminSession(ctx, req);
    const row = (await ctx.pool.query("SELECT encrypted,settings,updated_at FROM instance_settings WHERE name='sso_oidc'")).rows[0];
    let hasSecret = false;
    if (row?.encrypted) {
      try {
        hasSecret = Boolean((JSON.parse(unsealSecret(row.encrypted, ctx.config)) as { clientSecret?: string }).clientSecret);
      } catch {
        hasSecret = false;
      }
    }
    return {
      config: row ? { settings: row.settings, updated_at: row.updated_at, hasSecret } : null,
      mappings: (await ctx.pool.query("SELECT external_id,user_id FROM sso_mappings WHERE provider='oidc'")).rows,
    };
  });

  app.get('/api/sso/oidc/start', async (_req, reply) => {
    const { settings } = await oidcSettings();
    if (!ctx.config.publicUrl.startsWith('https://')) throw new ExternalError('sso_not_configured');
    const state = randomBytes(32).toString('base64url');
    const binding = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const verifier = createPkceVerifier();
    const challenge = createPkceChallenge(verifier);
    const redirectUri = new URL('/api/sso/oidc/callback', ctx.config.publicUrl).href;
    const url = buildOidcAuthorizationUrl({
      authorizationUrl: settings.authorizationUrl,
      clientId: settings.clientId,
      redirectUri,
      scopes: settings.scopes,
      state,
      nonce,
      codeChallenge: challenge,
    });

    await ctx.pool.query('DELETE FROM sso_states WHERE expires_at<now()');
    await ctx.pool.query("INSERT INTO sso_states VALUES($1,$2,now()+interval '10 minutes')", [
      hashToken(`oidc:${state}`),
      hashToken(`oidc:${binding}:${verifier}:${nonce}`),
    ]);
    reply.setCookie('baize_sso_oidc', `${binding}.${verifier}.${nonce}`, {
      path: '/api/sso/oidc',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 600,
    });
    return { url };
  });

  app.get('/api/sso/oidc/callback', async (req, reply) => {
    const q = z.object({ code: z.string().min(1).max(2000), state: z.string().min(20).max(200) }).parse(req.query);
    const cookieParts = String(req.cookies.baize_sso_oidc ?? '').split('.');
    const [binding = '', verifier = '', nonce = ''] = cookieParts;
    if (cookieParts.length !== 3 || !binding || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier) || !nonce) {
      throw new ExternalError('oauth_state_invalid');
    }

    const consumed = await ctx.pool.query(
      'DELETE FROM sso_states WHERE state_hash=$1 AND binding_hash=$2 AND expires_at>now() RETURNING state_hash',
      [hashToken(`oidc:${q.state}`), hashToken(`oidc:${binding}:${verifier}:${nonce}`)],
    );
    if (!consumed.rowCount) throw new ExternalError('oauth_state_invalid');
    reply.clearCookie('baize_sso_oidc', { path: '/api/sso/oidc' });

    const { settings, clientSecret } = await oidcSettings();
    const tokenEndpoint = validateOidcUrl(settings.tokenUrl);
    const redirectUri = new URL('/api/sso/oidc/callback', ctx.config.publicUrl).href;
    const tokenForm = new URLSearchParams({
      grant_type: 'authorization_code',
      code: q.code,
      redirect_uri: redirectUri,
      client_id: settings.clientId,
      client_secret: clientSecret,
      code_verifier: verifier,
    }).toString();

    const tokenRes = await transport(tokenEndpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: tokenForm,
      allowedOrigin: new URL(tokenEndpoint).origin,
    });
    if (tokenRes.status !== 200) throw new ExternalError('external_provider_failed');

    let tokenJson: Record<string, unknown>;
    try {
      tokenJson = JSON.parse(tokenRes.text) as Record<string, unknown>;
    } catch {
      throw new ExternalError('external_response_invalid');
    }
    if (!tokenJson || typeof tokenJson !== 'object' || tokenJson.error) {
      throw new ExternalError('external_response_invalid');
    }
    const accessToken = typeof tokenJson.access_token === 'string' && tokenJson.access_token.trim() ? tokenJson.access_token.trim() : undefined;
    const idToken = typeof tokenJson.id_token === 'string' && tokenJson.id_token.trim() ? tokenJson.id_token.trim() : undefined;
    if (!accessToken && !idToken) throw new ExternalError('external_response_invalid');

    const idClaims = idToken
      ? extractIdTokenIdentity(idToken, { clientId: settings.clientId, issuer: settings.issuer, nonce })
      : {};

    let userinfoClaims: { sub?: string; email?: string } = {};
    if (settings.userinfoUrl) {
      if (!accessToken) throw new ExternalError('external_response_invalid');
      const userinfoEndpoint = validateOidcUrl(settings.userinfoUrl);
      const infoRes = await transport(userinfoEndpoint, {
        method: 'GET',
        headers: {
          authorization: `Bearer ${accessToken}`,
          accept: 'application/json',
        },
        allowedOrigin: new URL(userinfoEndpoint).origin,
      });
      if (infoRes.status !== 200) throw new ExternalError('external_provider_failed');
      let infoJson: unknown;
      try {
        infoJson = JSON.parse(infoRes.text);
      } catch {
        throw new ExternalError('external_response_invalid');
      }
      userinfoClaims = extractUserinfoIdentity(infoJson);
    }

    const candidates = selectIdentityCandidates(settings.identityClaim ?? 'auto', idClaims, userinfoClaims);
    if (!candidates.length) throw new ExternalError('sso_identity_denied');

    let mapped: { id: string; email: string; name: string; is_admin: boolean } | undefined;
    for (const candidate of candidates) {
      const found = await ctx.pool.query(
        "SELECT u.id,u.email,u.name,u.is_admin FROM sso_mappings m JOIN users u ON u.id=m.user_id WHERE m.provider='oidc' AND m.external_id=$1",
        [candidate],
      );
      if (found.rows[0]) {
        mapped = found.rows[0];
        break;
      }
    }
    if (!mapped) throw new ExternalError('sso_identity_denied');

    const session = randomBytes(32).toString('hex');
    await ctx.pool.query("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')", [
      hashToken(session),
      mapped.id,
    ]);
    reply.setCookie('baize_session', session, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 604800 });
    await ctx.audit(mapped.id, null, 'sso.login', { provider: 'oidc' });
    return { user: mapped };
  });
}
