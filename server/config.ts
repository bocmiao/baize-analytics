import { resolve } from 'node:path';

export interface AppConfig {
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  keyPath: string;
  publicUrl: string;
  setupToken: string;
  trustedProxies: boolean | string[];
  isDev: boolean;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const dataDir = resolve(overrides.dataDir ?? process.env.DATA_DIR ?? './data');
  const trustedRaw = process.env.TRUSTED_PROXIES?.trim() ?? '';
  let trustedProxies: boolean | string[] = false;
  if (trustedRaw === 'true' || trustedRaw === '1') {
    trustedProxies = true;
  } else if (trustedRaw) {
    trustedProxies = trustedRaw.split(',').map((s) => s.trim()).filter(Boolean);
  }

  return {
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    port: overrides.port ?? Number(process.env.PORT ?? 3000),
    dataDir,
    dbPath: overrides.dbPath ?? resolve(dataDir, 'baize.db'),
    keyPath: overrides.keyPath ?? resolve(dataDir, 'master.key'),
    publicUrl: (overrides.publicUrl ?? process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, ''),
    setupToken: overrides.setupToken ?? process.env.SETUP_TOKEN ?? '',
    trustedProxies: overrides.trustedProxies ?? trustedProxies,
    isDev: overrides.isDev ?? process.env.NODE_ENV !== 'production',
  };
}
