// 帶 .ts 副檔名：每日資料整理腳本用 Node 直接執行時也會載入這個模組
import {
  listSources,
  threats,
  urlLookupKeys,
  type IndexedMaliciousList,
  type ListSource,
  type MaliciousHit,
  type MaliciousIndex,
  type MaliciousList,
  type Threat,
} from '../analysis/analyzeUrl.ts';
import { perUserSubdomainPlatforms, sharedPlatforms } from '../analysis/sharedPlatforms.ts';
import { urlShorteners } from '../analysis/urlShorteners.ts';

/**
 * 瀏覽器專用的二進位雜湊索引檔（malicious-index.bin，#34）：
 * 瀏覽器只需要「判斷使用者輸入的網址有沒有命中」以及命中後的來源、威脅類型與發現時間，
 * 不需要清單裡的原始網址文字。改存排序後的 64-bit SHA-256 雜湊與三張預先彙整的表
 * （完整網址、非共用平台網域、單人子網域），可把 25 萬筆清單從近 30 MB 縮到約 3.5 MB
 * （gzip 後約 2.4 MB），並省去瀏覽器內 JSON 解析與建索引的時間。
 *
 * 檔案結構（WTH1）：
 * - 4 bytes：magic `"WTH1"`
 * - 4 bytes：uint32 LE，標頭 JSON 的位元組長度
 * - N bytes：UTF-8 JSON 標頭（sourceUpdatedAt、sources、threats、baseMinute、counts）
 * - 三張表依序排列（url、domain、bareHost），每張表含：
 *   1. 排序後的 64-bit 雜湊差值（unsigned LEB128 varint）
 *   2. 時間欄：每筆為 varint(firstMinute - baseMinute) ＋ zigzag-varint(lastMinute - firstMinute)
 *   3. metadata：每筆 1 byte，`(sourceIdx << 2) | threatIdx`
 */

const MAGIC = [0x57, 0x54, 0x48, 0x31] as const; // "WTH1"
const MINUTE_MS = 60_000;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

type IndexHeader = {
  sourceUpdatedAt: MaliciousList['sourceUpdatedAt'];
  sources: ListSource[];
  threats: Threat[];
  baseMinute: number;
  counts: [number, number, number];
};

type EncodedRow = {
  hi: number;
  lo: number;
  sourceIdx: number;
  threatIdx: number;
  first: number;
  last: number;
};

type DecodedTable = {
  hi: Uint32Array;
  lo: Uint32Array;
  firstOffset: Uint32Array;
  lastOffset: Uint32Array;
  meta: Uint8Array;
};

/** 將惡意網址清單編碼成 WTH1 二進位雜湊索引 */
export function encodeMaliciousIndex(list: MaliciousList): Uint8Array {
  const urlRows = aggregateRows(list.entries, 'url');
  const domainRows = aggregateRows(list.entries, 'domain');
  const bareRows = aggregateRows(list.entries, 'bare');
  const allTables = [urlRows, domainRows, bareRows] as const;

  let baseMinute = Infinity;
  for (const table of allTables) {
    for (const row of table) {
      if (row.first < baseMinute) baseMinute = row.first;
      if (row.last < baseMinute) baseMinute = row.last;
    }
  }
  if (!Number.isFinite(baseMinute)) baseMinute = 0;

  const header: IndexHeader = {
    sourceUpdatedAt: list.sourceUpdatedAt,
    sources: [...listSources],
    threats: [...threats],
    baseMinute,
    counts: [urlRows.length, domainRows.length, bareRows.length],
  };
  const headerBytes = textEncoder.encode(JSON.stringify(header));
  const prefix = new Uint8Array(8);
  prefix.set(MAGIC, 0);
  new DataView(prefix.buffer).setUint32(4, headerBytes.length, true);

  const chunks: Uint8Array[] = [prefix, headerBytes];
  for (const table of allTables) {
    const hashBytes: number[] = [];
    const timeBytes: number[] = [];
    const metaBytes = new Uint8Array(table.length);
    let prevHi = 0;
    let prevLo = 0;
    for (let i = 0; i < table.length; i++) {
      const row = table[i];
      const borrow = row.lo < prevLo ? 1 : 0;
      const diffLo = (row.lo - prevLo) >>> 0;
      const diffHi = (row.hi - prevHi - borrow) >>> 0;
      writeVarint64(hashBytes, diffHi, diffLo);
      prevHi = row.hi;
      prevLo = row.lo;

      writeVarint32(timeBytes, row.first - baseMinute);
      // 用 zigzag 編碼差值：多數紀錄 firstSeen === lastSeen（差值 0 只占 1 byte），同時無損保留極端情況的負差值
      writeVarint32(timeBytes, zigzagEncode(row.last - row.first));
      metaBytes[i] = (row.sourceIdx << 2) | row.threatIdx;
    }
    chunks.push(new Uint8Array(hashBytes), new Uint8Array(timeBytes), metaBytes);
  }

  return concatBytes(chunks);
}

/** 解碼 WTH1 二進位雜湊索引；檔頭、長度或內容不合法時回傳 null */
export function decodeMaliciousIndex(bytes: Uint8Array): IndexedMaliciousList | null {
  if (bytes.length < 8) return null;
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = view.getUint32(4, true);
  if (8 + headerLen > bytes.length) return null;

  let parsedHeader: unknown;
  try {
    parsedHeader = JSON.parse(textDecoder.decode(bytes.subarray(8, 8 + headerLen)));
  } catch {
    return null;
  }
  if (!isValidHeader(parsedHeader)) return null;

  const reader = { pos: 8 + headerLen };
  const tables: DecodedTable[] = [];
  for (const count of parsedHeader.counts) {
    const table = readTable(bytes, reader, count, parsedHeader.sources.length, parsedHeader.threats.length);
    if (!table) return null;
    tables.push(table);
  }
  if (reader.pos !== bytes.length) return null;

  const [urlTable, domainTable, bareTable] = tables;
  const { baseMinute, sources, threats: threatList } = parsedHeader;
  const lookup = (table: DecodedTable, key: string): readonly MaliciousHit[] =>
    lookupInTable(table, key, baseMinute, sources, threatList);

  const index: MaliciousIndex = {
    byUrl: (matchKey) => lookup(urlTable, matchKey),
    byDomain: (hostname) => lookup(domainTable, hostname),
    byBareHost: (hostname) => lookup(bareTable, hostname),
  };

  return { sourceUpdatedAt: parsedHeader.sourceUpdatedAt, index };
}

function aggregateRows(entries: readonly MaliciousList['entries'][number][], mode: 'url' | 'domain' | 'bare'): EncodedRow[] {
  const byKey = new Map<string, { key: string; sourceIdx: number; threatIdx: number; first: number; last: number }>();
  for (const entry of entries) {
    const keys = urlLookupKeys(entry.url);
    if (!keys) continue;
    const { matchKey, hostname } = keys;

    let key: string;
    if (mode === 'url') {
      key = matchKey;
    } else if (mode === 'domain') {
      if (isUnder(hostname, urlShorteners) || isUnder(hostname, sharedPlatforms)) continue;
      key = hostname;
    } else {
      if (matchKey !== hostname) continue;
      if (!perUserSubdomainPlatforms.some((platform) => hostname.endsWith(`.${platform}`))) continue;
      key = hostname;
    }

    const sourceIdx = listSources.indexOf(entry.source);
    const threatIdx = threats.indexOf(entry.threat);
    if (sourceIdx < 0 || threatIdx < 0) continue;

    const first = Math.floor(Date.parse(entry.firstSeen) / MINUTE_MS);
    const last = Math.floor(Date.parse(entry.lastSeen) / MINUTE_MS);
    if (!Number.isFinite(first) || !Number.isFinite(last)) continue;

    const dedupeKey = `${key}\0${sourceIdx}\0${threatIdx}`;
    const existing = byKey.get(dedupeKey);
    if (existing) {
      if (first < existing.first) existing.first = first;
      if (last > existing.last) existing.last = last;
    } else {
      byKey.set(dedupeKey, { key, sourceIdx, threatIdx, first, last });
    }
  }

  const rows: EncodedRow[] = [];
  for (const record of byKey.values()) {
    const [hi, lo] = sha256Hash64(record.key);
    rows.push({
      hi,
      lo,
      sourceIdx: record.sourceIdx,
      threatIdx: record.threatIdx,
      first: record.first,
      last: record.last,
    });
  }
  rows.sort((a, b) => a.hi - b.hi || a.lo - b.lo || a.sourceIdx - b.sourceIdx || a.threatIdx - b.threatIdx);
  return rows;
}

function readTable(
  bytes: Uint8Array,
  reader: { pos: number },
  count: number,
  sourceCount: number,
  threatCount: number,
): DecodedTable | null {
  const hi = new Uint32Array(count);
  const lo = new Uint32Array(count);
  const firstOffset = new Uint32Array(count);
  const lastOffset = new Uint32Array(count);

  let prevHi = 0;
  let prevLo = 0;
  for (let i = 0; i < count; i++) {
    let dLo = 0;
    let dHi = 0;
    let shift = 0;
    while (true) {
      if (reader.pos >= bytes.length || shift > 63) return null;
      const byte = bytes[reader.pos++];
      const low7 = byte & 0x7f;
      if (shift < 28) {
        dLo |= low7 << shift;
      } else if (shift === 28) {
        dLo |= (low7 & 0x0f) << 28;
        dHi |= low7 >>> 4;
      } else {
        dHi |= low7 << (shift - 32);
      }
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    const sumLo = prevLo + (dLo >>> 0);
    const carry = sumLo >= 0x100000000 ? 1 : 0;
    prevLo = sumLo >>> 0;
    prevHi = (prevHi + (dHi >>> 0) + carry) >>> 0;
    hi[i] = prevHi;
    lo[i] = prevLo;
  }

  for (let i = 0; i < count; i++) {
    const first = readVarint32(bytes, reader);
    if (first === null) return null;
    const rawDiff = readVarint32(bytes, reader);
    if (rawDiff === null) return null;
    const last = first + zigzagDecode(rawDiff);
    if (last < 0) return null;
    firstOffset[i] = first;
    lastOffset[i] = last >>> 0;
  }

  if (reader.pos + count > bytes.length) return null;
  const meta = bytes.subarray(reader.pos, reader.pos + count);
  reader.pos += count;

  for (let i = 0; i < count; i++) {
    const sourceIdx = meta[i] >>> 2;
    const threatIdx = meta[i] & 0x03;
    if (sourceIdx >= sourceCount || threatIdx >= threatCount) return null;
  }

  return { hi, lo, firstOffset, lastOffset, meta };
}

function lookupInTable(
  table: DecodedTable,
  key: string,
  baseMinute: number,
  sources: readonly ListSource[],
  threatList: readonly Threat[],
): MaliciousHit[] {
  const { hi, lo, firstOffset, lastOffset, meta } = table;
  const count = hi.length;
  if (count === 0) return [];

  const [targetHi, targetLo] = sha256Hash64(key);
  let low = 0;
  let high = count;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (hi[mid] < targetHi || (hi[mid] === targetHi && lo[mid] < targetLo)) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  const hits: MaliciousHit[] = [];
  for (let i = low; i < count && hi[i] === targetHi && lo[i] === targetLo; i++) {
    hits.push({
      source: sources[meta[i] >>> 2],
      threat: threatList[meta[i] & 0x03],
      firstSeen: new Date((baseMinute + firstOffset[i]) * MINUTE_MS).toISOString(),
      lastSeen: new Date((baseMinute + lastOffset[i]) * MINUTE_MS).toISOString(),
    });
  }
  return hits;
}

function isValidHeader(value: unknown): value is IndexHeader {
  if (!isObject(value) || !isObject(value.sourceUpdatedAt)) return false;
  if (!Array.isArray(value.sources) || !value.sources.every((s) => typeof s === 'string')) return false;
  if (!Array.isArray(value.threats) || !value.threats.every((t) => typeof t === 'string')) return false;
  if (value.sources.length > 64 || value.threats.length > 4) return false;
  if (typeof value.baseMinute !== 'number' || !Number.isInteger(value.baseMinute)) return false;
  if (!Array.isArray(value.counts) || value.counts.length !== 3) return false;
  return value.counts.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUnder(hostname: string, domains: readonly string[]): boolean {
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function writeVarint64(out: number[], hi: number, lo: number): void {
  let value = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
  while (value >= 0x80n) {
    out.push(Number(value & 0x7fn) | 0x80);
    value >>= 7n;
  }
  out.push(Number(value));
}

function writeVarint32(out: number[], value: number): void {
  let n = value >>> 0;
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
}

function readVarint32(bytes: Uint8Array, reader: { pos: number }): number | null {
  let result = 0;
  let shift = 0;
  while (true) {
    if (reader.pos >= bytes.length || shift > 28) return null;
    const byte = bytes[reader.pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return result >>> 0;
    shift += 7;
  }
}

function zigzagEncode(n: number): number {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

function zigzagDecode(n: number): number {
  return (n >>> 1) ^ -(n & 1);
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

// 標準 SHA-256 同步實作（FIPS 180-4），取前 64 bits：
// - 用密碼學雜湊避免蓄意碰撞（相較 FNV/Murmur 不會被構造碰撞來誤判正常網站）
// - 同步執行讓 analyzeUrl 保持純同步函式，不需改動呼叫端為 async，且 Node 與瀏覽器共用同一份程式碼
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const sha256Words = new Uint32Array(64);

/** 計算 UTF-8 字串的 SHA-256 前 64 bits，回傳大端序的 `[hi, lo]`（兩個 uint32） */
export function sha256Hash64(text: string): [number, number] {
  const bytes = textEncoder.encode(text);
  const bitLen = bytes.length * 8;
  const totalLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(totalLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) sha256Words[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const w15 = sha256Words[i - 15];
      const w2 = sha256Words[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      sha256Words[i] = (sha256Words[i - 16] + s0 + sha256Words[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + sha256Words[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1];
}
