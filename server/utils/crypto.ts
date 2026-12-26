import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export function newId(): string {
  return randomUUID();
}

export function newSiteId(): string {
  return `bz_${randomBytes(6).toString('hex')}`;
}

export function newToken(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function ensureMasterKey(keyPath: string): Buffer {
  mkdirSync(dirname(keyPath), { recursive: true });
  if (existsSync(keyPath)) {
    const raw = readFileSync(keyPath);
    if (raw.length === 32) return raw;
    const trimmed = raw.toString('utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(trimmed)) return Buffer.from(trimmed, 'hex');
  }
  const key = randomBytes(32);
  writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 });
  return key;
}

export function encryptSecret(plaintext: string, masterKey: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', masterKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptSecret(envelope: string, masterKey: Buffer): string {
  const parts = envelope.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted secret format');
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv('aes-256-gcm', masterKey, Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

export function maskSecret(secret: string): string {
  if (!secret) return '';
  if (secret.length <= 8) return '••••••••';
  return `${secret.slice(0, 4)}••••••${secret.slice(-4)}`;
}

export function privacyHash(saltSecret: string, scope: string, ...parts: string[]): string {
  return createHmac('sha256', saltSecret)
    .update(`${scope}:${parts.join('|')}`)
    .digest('hex')
    .slice(0, 24);
}

export function maskIpAddress(ip: string): string {
  if (!ip) return 'unknown';
  const clean = ip.replace(/^::ffff:/, '');
  if (clean.includes('.')) {
    const octets = clean.split('.');
    if (octets.length === 4) return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  }
  if (clean.includes(':')) {
    const blocks = clean.split(':').slice(0, 3);
    return `${blocks.join(':')}::/48`;
  }
  return clean;
}

function ipv4ToInt(ip: string): number | null {
  const clean = ip.replace(/^::ffff:/, '');
  const parts = clean.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    const val = Number(part);
    if (!Number.isInteger(val) || val < 0 || val > 255) return null;
    num = (num << 8) | val;
  }
  return num >>> 0;
}

export function ipMatchesRule(ip: string, rule: string): boolean {
  const cleanIp = ip.replace(/^::ffff:/, '').trim();
  const cleanRule = rule.trim();
  if (!cleanRule) return false;
  if (cleanIp === cleanRule) return true;

  if (cleanRule.includes('/')) {
    const [base, prefixStr] = cleanRule.split('/');
    const prefix = Number(prefixStr);
    const ipInt = ipv4ToInt(cleanIp);
    const baseInt = ipv4ToInt(base);
    if (ipInt !== null && baseInt !== null && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
      const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
      return (ipInt & mask) === (baseInt & mask);
    }
  }
  return false;
}
