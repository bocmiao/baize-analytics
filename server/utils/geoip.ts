// Offline ip2region XDB reader (Apache-2.0 OR MIT upstream data format).
// Zero external dependencies; loads ip2region_v4.xdb / ip2region_v6.xdb from DATA_DIR/geoip if present.
import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { resolve } from 'node:path';

export interface GeoInfo {
  country: string;
  region: string;
  city: string;
  isp: string;
}

const HEADER_BYTES = 256;
const VECTOR_BYTES = 256 * 256 * 8;

function parseIpBytes(rawIp: string): { family: 4 | 6; bytes: Buffer } | null {
  const clean = rawIp.trim().replace(/^::ffff:/i, '');
  const kind = isIP(clean);
  if (kind === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    // Skip loopback / RFC1918 private IPs
    if (
      parts[0] === 127 ||
      parts[0] === 10 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return null;
    }
    return { family: 4, bytes: Buffer.from(parts) };
  }
  if (kind === 6) {
    if (clean === '::1' || clean.toLowerCase().startsWith('fe80:') || clean.toLowerCase().startsWith('fc') || clean.toLowerCase().startsWith('fd')) {
      return null;
    }
    const halves = clean.split('::');
    if (halves.length > 2) return null;
    const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
    const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
    // Handle embedded IPv4 tail if any
    if (right.length && right[right.length - 1].includes('.')) {
      const v4 = parseIpBytes(right.pop()!);
      if (!v4) return null;
      right.push(((v4.bytes[0] << 8) | v4.bytes[1]).toString(16));
      right.push(((v4.bytes[2] << 8) | v4.bytes[3]).toString(16));
    }
    const missing = 8 - (left.length + right.length);
    if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
    const groups = [...left, ...Array.from({ length: missing }, () => '0'), ...right];
    if (groups.length !== 8) return null;
    const buf = Buffer.alloc(16);
    for (let i = 0; i < 8; i++) {
      const val = parseInt(groups[i], 16);
      if (!Number.isFinite(val) || val < 0 || val > 0xffff) return null;
      buf.writeUInt16BE(val, i * 2);
    }
    return { family: 6, bytes: buf };
  }
  return null;
}

class XdbSearcher {
  private readonly family: 4 | 6;
  private readonly addrBytes: number;
  private readonly entryBytes: number;
  private readonly start: number;
  private readonly end: number;

  constructor(private readonly data: Buffer, expectedFamily: 4 | 6) {
    if (data.length < HEADER_BYTES + VECTOR_BYTES) throw new Error('Invalid XDB size');
    const structure = data.readUInt16LE(0);
    const family = structure === 2 ? 4 : data.readUInt16LE(16);
    if ((family !== 4 && family !== 6) || family !== expectedFamily) {
      throw new Error('Unexpected XDB family');
    }
    this.family = family;
    this.addrBytes = family === 4 ? 4 : 16;
    this.entryBytes = this.addrBytes * 2 + 6;
    this.start = data.readUInt32LE(8);
    this.end = data.readUInt32LE(12);
  }

  private compare(ip: Buffer, offset: number): number {
    for (let i = 0; i < this.addrBytes; i++) {
      const targetOffset = this.family === 4 ? offset + (this.addrBytes - 1 - i) : offset + i;
      const diff = ip[i] - this.data[targetOffset];
      if (diff !== 0) return diff;
    }
    return 0;
  }

  search(ipBytes: Buffer): string | null {
    const vectorOffset = HEADER_BYTES + (ipBytes[0] * 256 + ipBytes[1]) * 8;
    const sPtr = this.data.readUInt32LE(vectorOffset);
    const ePtr = this.data.readUInt32LE(vectorOffset + 4);
    if (sPtr === 0 && ePtr === 0) return null;
    if (sPtr < this.start || ePtr > this.end || ePtr < sPtr) return null;

    let low = 0;
    let high = Math.floor((ePtr - sPtr) / this.entryBytes);
    while (low <= high) {
      const mid = (low + high) >> 1;
      const p = sPtr + mid * this.entryBytes;
      if (this.compare(ipBytes, p) < 0) {
        high = mid - 1;
      } else if (this.compare(ipBytes, p + this.addrBytes) > 0) {
        low = mid + 1;
      } else {
        const dataLen = this.data.readUInt16LE(p + this.addrBytes * 2);
        const dataPtr = this.data.readUInt32LE(p + this.addrBytes * 2 + 2);
        if (!dataLen || dataPtr + dataLen > this.data.length) return null;
        return this.data.subarray(dataPtr, dataPtr + dataLen).toString('utf8');
      }
    }
    return null;
  }
}

const CN_COUNTRY_TO_ISO: Record<string, string> = {
  中国: 'CN', 美国: 'US', 日本: 'JP', 新加坡: 'SG', 德国: 'DE', 英国: 'GB',
  韩国: 'KR', 加拿大: 'CA', 法国: 'FR', 澳大利亚: 'AU', 荷兰: 'NL', 俄罗斯: 'RU',
};

function normalizeProvince(raw: string): string {
  return raw.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/u, '').trim() || raw;
}

function normalizeIsp(raw: string): string {
  if (raw === '电信') return '中国电信';
  if (raw === '联通') return '中国联通';
  if (raw === '移动') return '中国移动';
  return raw;
}

function parseXdbRecord(record: string | null): GeoInfo | null {
  if (!record) return null;
  const fields = record.split('|').map((s) => (s === '0' || s === '-' ? '' : s.trim()));
  if (fields.length !== 5) return null;

  // Layout v3: countryName | region | city | isp | iso2
  if (/^[A-Za-z]{2}$/.test(fields[4])) {
    const iso = fields[4].toUpperCase();
    const rawRegion = fields[1];
    return {
      country: iso,
      region: rawRegion ? (iso === 'CN' ? normalizeProvince(rawRegion) : rawRegion) : 'Unknown',
      city: fields[2] ? fields[2].replace(/市$/u, '') : 'Unknown',
      isp: fields[3] ? normalizeIsp(fields[3]) : 'Unknown',
    };
  }

  // Layout v2: countryName | 0 | region | city | isp
  const cName = fields[0];
  let iso = CN_COUNTRY_TO_ISO[cName] || 'Unknown';
  let rawRegion = fields[2];
  if (rawRegion === '香港') iso = 'HK';
  else if (rawRegion === '澳门') iso = 'MO';
  else if (rawRegion === '台湾省' || rawRegion === '台湾') iso = 'TW';

  return {
    country: iso,
    region: rawRegion ? (iso === 'CN' ? normalizeProvince(rawRegion) : rawRegion) : 'Unknown',
    city: fields[3] ? fields[3].replace(/市$/u, '') : 'Unknown',
    isp: fields[4] ? normalizeIsp(fields[4]) : 'Unknown',
  };
}

let loaded = false;
let v4Searcher: XdbSearcher | null = null;
let v6Searcher: XdbSearcher | null = null;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const dataDir = process.env.DATA_DIR || resolve('data');
  const candidatesV4 = [
    resolve(dataDir, 'geoip/ip2region_v4.xdb'),
    resolve('packages/ip2region-data/data/ip2region_v4.xdb'),
  ];
  const candidatesV6 = [
    resolve(dataDir, 'geoip/ip2region_v6.xdb'),
    resolve('packages/ip2region-data/data/ip2region_v6.xdb'),
  ];

  for (const p of candidatesV4) {
    if (existsSync(p)) {
      try {
        v4Searcher = new XdbSearcher(readFileSync(p), 4);
        break;
      } catch {}
    }
  }
  for (const p of candidatesV6) {
    if (existsSync(p)) {
      try {
        v6Searcher = new XdbSearcher(readFileSync(p), 6);
        break;
      } catch {}
    }
  }
}

export function lookupOfflineGeoIp(ip: string): GeoInfo | null {
  ensureLoaded();
  if (!v4Searcher && !v6Searcher) return null;
  const parsed = parseIpBytes(ip);
  if (!parsed) return null;
  const raw =
    parsed.family === 4 ? v4Searcher?.search(parsed.bytes) ?? null : v6Searcher?.search(parsed.bytes) ?? null;
  return parseXdbRecord(raw);
}
