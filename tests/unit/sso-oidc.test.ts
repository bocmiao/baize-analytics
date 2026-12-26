import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  registerSSO,
  validateOidcUrl,
  createPkceVerifier,
  createPkceChallenge,
  buildOidcAuthorizationUrl,
  extractIdTokenIdentity,
  selectIdentityCandidates,
} from '../../src/server/sso.js';
import { ExternalError } from '../../src/server/external-errors.js';
import { resolveApiError } from '../../src/shared/error-codes.js';
import type { AppContext, User } from '../../src/server/context.js';
import type { OutboundOptions, Transport } from '../../src/server/outbound.js';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

function createFakePool(adminUser: User) {
  const instanceSettings = new Map<string, { encrypted: unknown; settings: Record<string, unknown>; updated_at: string }>();
  const ssoMappings: Array<{ provider: string; external_id: string; user_id: string }> = [];
  const ssoStates = new Map<string, { state_hash: string; binding_hash: string; expiresAt: number }>();
  const authSessions: Array<{ token_hash: string; user_id: string }> = [];
  const users = new Map<string, User>([[adminUser.id, adminUser]]);

  async function query(sql: string, params: unknown[] = []) {
    const text = sql.trim();
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("SELECT 1 FROM sso_config WHERE id=true AND settings->>'enabled'='true'")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("SELECT settings FROM instance_settings WHERE name='sso_oidc'")) {
      const row = instanceSettings.get('sso_oidc');
      return { rows: row ? [{ settings: row.settings }] : [], rowCount: row ? 1 : 0 };
    }
    if (text.startsWith("SELECT encrypted FROM instance_settings WHERE name='sso_oidc'")) {
      const row = instanceSettings.get('sso_oidc');
      return { rows: row ? [{ encrypted: row.encrypted }] : [], rowCount: row ? 1 : 0 };
    }
    if (text.startsWith("SELECT encrypted,settings,updated_at FROM instance_settings WHERE name='sso_oidc'")) {
      const row = instanceSettings.get('sso_oidc');
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (text.startsWith("SELECT encrypted,settings FROM instance_settings WHERE name='sso_oidc'")) {
      const row = instanceSettings.get('sso_oidc');
      return { rows: row ? [{ encrypted: row.encrypted, settings: row.settings }] : [], rowCount: row ? 1 : 0 };
    }
    if (text.startsWith("INSERT INTO instance_settings(name,encrypted,settings) VALUES('sso_oidc'")) {
      instanceSettings.set('sso_oidc', {
        encrypted: params[0],
        settings: params[1] as Record<string, unknown>,
        updated_at: new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (text === "DELETE FROM sso_mappings WHERE provider='oidc'") {
      for (let i = ssoMappings.length - 1; i >= 0; i--) {
        if (ssoMappings[i]!.provider === 'oidc') ssoMappings.splice(i, 1);
      }
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("INSERT INTO sso_mappings(provider,external_id,user_id) VALUES('oidc'")) {
      ssoMappings.push({ provider: 'oidc', external_id: String(params[0]), user_id: String(params[1]) });
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("SELECT external_id,user_id FROM sso_mappings WHERE provider='oidc'")) {
      const rows = ssoMappings.filter((m) => m.provider === 'oidc').map((m) => ({ external_id: m.external_id, user_id: m.user_id }));
      return { rows, rowCount: rows.length };
    }
    if (text === 'DELETE FROM sso_states WHERE expires_at<now()') {
      const now = Date.now();
      for (const [k, v] of ssoStates.entries()) {
        if (v.expiresAt <= now) ssoStates.delete(k);
      }
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith('INSERT INTO sso_states VALUES($1,$2')) {
      const stateHash = String(params[0]);
      ssoStates.set(stateHash, {
        state_hash: stateHash,
        binding_hash: String(params[1]),
        expiresAt: Date.now() + 600_000,
      });
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith('DELETE FROM sso_states WHERE state_hash=$1 AND binding_hash=$2')) {
      const stateHash = String(params[0]);
      const bindingHash = String(params[1]);
      const row = ssoStates.get(stateHash);
      if (row && row.binding_hash === bindingHash && row.expiresAt > Date.now()) {
        ssoStates.delete(stateHash);
        return { rows: [{ state_hash: stateHash }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }
    if (text.includes("FROM sso_mappings m JOIN users u ON u.id=m.user_id WHERE m.provider='oidc' AND m.external_id=$1")) {
      const extId = String(params[0]);
      const hit = ssoMappings.find((m) => m.provider === 'oidc' && m.external_id === extId);
      const user = hit ? users.get(hit.user_id) : undefined;
      return { rows: user ? [user] : [], rowCount: user ? 1 : 0 };
    }
    if (text.startsWith('INSERT INTO auth_sessions')) {
      authSessions.push({ token_hash: String(params[0]), user_id: String(params[1]) });
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unhandled SQL in unit test fake pool: ${text}`);
  }

  const client = { query, release: () => {} } as unknown as PoolClient;
  const pool = {
    query,
    connect: async () => client,
  } as unknown as Pool;

  return { pool, instanceSettings, ssoMappings, ssoStates, authSessions };
}

describe('Generic OIDC + PKCE (S256) SSO unit suite', () => {
  it('validates HTTPS and blocks SSRF / non-HTTPS / credentialed OIDC URLs', () => {
    expect(validateOidcUrl('https://id.miao.club/oauth/authorize')).toBe('https://id.miao.club/oauth/authorize');
    expect(() => validateOidcUrl('http://id.miao.club/oauth/authorize')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://user:pass@id.miao.club/oauth/token')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://localhost:8443/oauth/token')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://127.0.0.1/oauth/token')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://169.254.169.254/latest/meta-data')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://10.0.0.5/oauth/token')).toThrowError(ExternalError);
    expect(() => validateOidcUrl('https://[::1]/oauth/token')).toThrowError(ExternalError);
  });

  it('generates RFC 7636 S256 PKCE verifier/challenge and authorization URL', () => {
    const verifier = createPkceVerifier();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const challenge = createPkceChallenge(verifier);
    expect(challenge).toBe(createHash('sha256').update(verifier, 'ascii').digest('base64url'));

    const authUrl = new URL(
      buildOidcAuthorizationUrl({
        authorizationUrl: 'https://id.miao.club/oidc/auth',
        clientId: 'baize-web',
        redirectUri: 'https://baize.miao.club/api/sso/oidc/callback',
        scopes: ['openid', 'profile', 'email'],
        state: 'state-12345678901234567890',
        nonce: 'nonce-12345678901234567890',
        codeChallenge: challenge,
      }),
    );
    expect(authUrl.origin + authUrl.pathname).toBe('https://id.miao.club/oidc/auth');
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('client_id')).toBe('baize-web');
    expect(authUrl.searchParams.get('code_challenge')).toBe(challenge);
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('scope')).toBe('openid profile email');
  });

  it('validates ID token claims (aud, iss, exp, nonce, email_verified) and cross-checks userinfo sub', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const validToken = makeJwt({
      iss: 'https://id.miao.club',
      aud: 'baize-client',
      sub: 'user-sub-01',
      email: 'Admin@Miao.Club',
      email_verified: true,
      nonce: 'n-expected',
      exp: nowSec + 300,
    });
    const claims = extractIdTokenIdentity(validToken, {
      clientId: 'baize-client',
      issuer: 'https://id.miao.club/',
      nonce: 'n-expected',
      nowSec,
    });
    expect(claims).toEqual({ sub: 'user-sub-01', email: 'admin@miao.club' });

    // Unverified email must not be trusted for account mapping
    const unverifiedEmailToken = makeJwt({
      aud: 'baize-client',
      sub: 'user-sub-02',
      email: 'spoof@miao.club',
      email_verified: false,
      nonce: 'n-expected',
      exp: nowSec + 300,
    });
    expect(
      extractIdTokenIdentity(unverifiedEmailToken, { clientId: 'baize-client', nonce: 'n-expected', nowSec }),
    ).toEqual({ sub: 'user-sub-02', email: undefined });

    // Mismatched nonce rejected
    expect(() =>
      extractIdTokenIdentity(validToken, { clientId: 'baize-client', nonce: 'wrong-nonce', nowSec }),
    ).toThrowError(ExternalError);

    // Conflicting sub between id_token and userinfo rejected (OIDC Core §5.3.2)
    expect(() =>
      selectIdentityCandidates('auto', { sub: 'sub-a' }, { sub: 'sub-b', email: 'a@miao.club' }),
    ).toThrowError(ExternalError);
  });

  describe('Fastify OIDC route flow (admin configure -> PKCE start -> token & userinfo callback)', () => {
    let app: FastifyInstance;
    let adminUser: User;
    let fakeDb: ReturnType<typeof createFakePool>;
    let capturedCalls: Array<{ url: string; options?: OutboundOptions }>;
    let nextTokenPayload: Record<string, unknown>;
    let nextUserinfoPayload: Record<string, unknown>;

    beforeEach(async () => {
      adminUser = { id: randomUUID(), email: 'owner@miao.club', name: 'Miao', is_admin: true };
      fakeDb = createFakePool(adminUser);
      capturedCalls = [];
      nextTokenPayload = { access_token: 'oidc-access-token' };
      nextUserinfoPayload = { sub: 'miao-uid-42', email: 'owner@miao.club', email_verified: true };

      const transport: Transport = async (url, options) => {
        capturedCalls.push({ url, options });
        if (url === 'https://id.miao.club/oauth/token') {
          return { status: 200, headers: {}, text: JSON.stringify(nextTokenPayload) };
        }
        if (url === 'https://id.miao.club/oauth/userinfo') {
          return { status: 200, headers: {}, text: JSON.stringify(nextUserinfoPayload) };
        }
        throw new Error(`Unexpected outbound URL: ${url}`);
      };

      const ctx: AppContext = {
        pool: fakeDb.pool,
        redis: null,
        config: {
          dataDir: '/tmp/baize-unit',
          masterKey: randomBytes(32),
          publicUrl: 'https://baize.miao.club',
        },
        user: async () => adminUser,
        authorize: async () => adminUser,
        audit: async () => {},
      };

      app = Fastify({ logger: false });
      await app.register(cookie);
      app.setErrorHandler((error, _req, reply) => {
        if (error instanceof ExternalError) return reply.code(error.statusCode).send({ error: error.code, message: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'invalid_request' });
        const { statusCode, ...body } = resolveApiError(error);
        return reply.code(statusCode).send(body);
      });
      await registerSSO(app, ctx, transport);
    });

    afterEach(async () => {
      await app.close();
    });

    it('enforces admin cookie, seals clientSecret, retains secret on update, and completes PKCE login', async () => {
      // Unauthenticated PUT rejected
      const unauth = await app.inject({
        method: 'PUT',
        url: '/api/admin/sso/oidc',
        payload: {
          clientId: 'baize',
          clientSecret: 'super-secret-oidc-key',
          authorizationUrl: 'https://id.miao.club/oauth/authorize',
          tokenUrl: 'https://id.miao.club/oauth/token',
          enabled: true,
          mappings: [],
        },
      });
      expect(unauth.statusCode).toBe(403);

      // SSRF endpoint rejected during config save
      const ssrfSave = await app.inject({
        method: 'PUT',
        url: '/api/admin/sso/oidc',
        cookies: { baize_session: 'admin-cookie' },
        payload: {
          clientId: 'baize',
          clientSecret: 'super-secret-oidc-key',
          authorizationUrl: 'https://id.miao.club/oauth/authorize',
          tokenUrl: 'https://127.0.0.1/oauth/token',
          enabled: true,
          mappings: [],
        },
      });
      expect(ssrfSave.statusCode).toBe(403);

      // Valid configuration save (mapping by email)
      const saveRes = await app.inject({
        method: 'PUT',
        url: '/api/admin/sso/oidc',
        cookies: { baize_session: 'admin-cookie' },
        payload: {
          displayName: 'Miao ID',
          clientId: 'baize-prod',
          clientSecret: 'super-secret-oidc-key',
          authorizationUrl: 'https://id.miao.club/oauth/authorize',
          tokenUrl: 'https://id.miao.club/oauth/token',
          userinfoUrl: 'https://id.miao.club/oauth/userinfo',
          issuer: 'https://id.miao.club',
          enabled: true,
          mappings: [{ externalId: 'Owner@Miao.Club', userId: adminUser.id }],
        },
      });
      expect(saveRes.statusCode).toBe(200);

      // Admin read never leaks clientSecret; public /api/sso reflects enabled OIDC
      const adminRead = await app.inject({
        method: 'GET',
        url: '/api/admin/sso/oidc',
        cookies: { baize_session: 'admin-cookie' },
      });
      expect(adminRead.statusCode).toBe(200);
      expect(adminRead.body).not.toContain('super-secret-oidc-key');
      expect(adminRead.json().config.hasSecret).toBe(true);

      // Update without clientSecret retains existing sealed secret
      const updateRes = await app.inject({
        method: 'PUT',
        url: '/api/admin/sso/oidc',
        cookies: { baize_session: 'admin-cookie' },
        payload: {
          displayName: 'Miao ID Lite',
          clientId: 'baize-prod',
          authorizationUrl: 'https://id.miao.club/oauth/authorize',
          tokenUrl: 'https://id.miao.club/oauth/token',
          userinfoUrl: 'https://id.miao.club/oauth/userinfo',
          issuer: 'https://id.miao.club',
          enabled: true,
          mappings: [{ externalId: 'owner@miao.club', userId: adminUser.id }],
        },
      });
      expect(updateRes.statusCode).toBe(200);

      const ssoStatus = await app.inject({ method: 'GET', url: '/api/sso' });
      expect(ssoStatus.json()).toEqual({ wecom: false, oidc: true, oidcDisplayName: 'Miao ID Lite' });

      // Start OIDC PKCE flow
      const startRes = await app.inject({ method: 'GET', url: '/api/sso/oidc/start' });
      expect(startRes.statusCode).toBe(200);
      const authUrl = new URL(startRes.json().url);
      expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
      const state = authUrl.searchParams.get('state')!;
      const nonce = authUrl.searchParams.get('nonce')!;
      const challenge = authUrl.searchParams.get('code_challenge')!;
      const oidcCookie = startRes.cookies.find((c) => c.name === 'baize_sso_oidc')!;
      expect(oidcCookie.httpOnly).toBe(true);
      expect(oidcCookie.secure).toBe(true);

      // Tampered cookie fails state/PKCE verification without consuming valid state
      const tampered = await app.inject({
        method: 'GET',
        url: `/api/sso/oidc/callback?code=auth-code-1&state=${encodeURIComponent(state)}`,
        cookies: { baize_sso_oidc: 'wrong.verifier_that_is_at_least_forty_three_chars_long_12345.nonce' },
      });
      expect(tampered.statusCode).toBe(400);

      // Prepare back-channel ID token matching clientId, issuer, and nonce
      nextTokenPayload = {
        access_token: 'oidc-access-token-xyz',
        token_type: 'Bearer',
        id_token: makeJwt({
          iss: 'https://id.miao.club',
          aud: 'baize-prod',
          sub: 'miao-uid-42',
          nonce,
          exp: Math.floor(Date.now() / 1000) + 300,
        }),
      };

      // Valid callback exchanges code with exact PKCE code_verifier matching S256 challenge
      const cbRes = await app.inject({
        method: 'GET',
        url: `/api/sso/oidc/callback?code=auth-code-1&state=${encodeURIComponent(state)}`,
        cookies: { baize_sso_oidc: oidcCookie.value },
      });
      expect(cbRes.statusCode).toBe(200);
      expect(cbRes.json().user.id).toBe(adminUser.id);
      expect(cbRes.cookies.find((c) => c.name === 'baize_session')?.httpOnly).toBe(true);

      const tokenCall = capturedCalls.find((c) => c.url === 'https://id.miao.club/oauth/token')!;
      const sentForm = new URLSearchParams(tokenCall.options?.body ?? '');
      expect(sentForm.get('grant_type')).toBe('authorization_code');
      expect(sentForm.get('client_secret')).toBe('super-secret-oidc-key');
      const sentVerifier = sentForm.get('code_verifier')!;
      expect(createPkceChallenge(sentVerifier)).toBe(challenge);

      const userinfoCall = capturedCalls.find((c) => c.url === 'https://id.miao.club/oauth/userinfo')!;
      expect(userinfoCall.options?.headers?.authorization).toBe('Bearer oidc-access-token-xyz');

      // Replay of the same state + cookie is rejected (one-use state consumed)
      const replayRes = await app.inject({
        method: 'GET',
        url: `/api/sso/oidc/callback?code=auth-code-1&state=${encodeURIComponent(state)}`,
        cookies: { baize_sso_oidc: oidcCookie.value },
      });
      expect(replayRes.statusCode).toBe(400);

      // Unmapped external identity is denied with 403 and creates zero sessions
      const sessionsBefore = fakeDb.authSessions.length;
      nextUserinfoPayload = { sub: 'stranger-99', email: 'stranger@other.org', email_verified: true };
      const start2 = await app.inject({ method: 'GET', url: '/api/sso/oidc/start' });
      const url2 = new URL(start2.json().url);
      nextTokenPayload = {
        access_token: 'stranger-token',
        id_token: makeJwt({
          iss: 'https://id.miao.club',
          aud: 'baize-prod',
          sub: 'stranger-99',
          nonce: url2.searchParams.get('nonce'),
          exp: Math.floor(Date.now() / 1000) + 300,
        }),
      };
      const deniedRes = await app.inject({
        method: 'GET',
        url: `/api/sso/oidc/callback?code=auth-code-2&state=${encodeURIComponent(url2.searchParams.get('state')!)}`,
        cookies: { baize_sso_oidc: start2.cookies.find((c) => c.name === 'baize_sso_oidc')!.value },
      });
      expect(deniedRes.statusCode).toBe(403);
      expect(fakeDb.authSessions.length).toBe(sessionsBefore);
    });
  });
});
