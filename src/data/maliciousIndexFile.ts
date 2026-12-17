// 帶 .ts 副檔名：每日資料整理腳本用 Node 直接執行時也會載入這個模組
import {
  listSources,
  threats,
  urlIndexKeys,
  type IndexedMaliciousList,
  type ListSource,
  type MaliciousHit,
  type MaliciousIndex,
  type MaliciousList,
  type Threat,
  type UrlIndexKeys,
} from '../analysis/analyzeUrl.ts';
import { sha256Hash64 } from './sha256.ts';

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
 * - 三張表依序排列（url、domain、perUserSubdomain），每張表含：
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
  const perUserSubdomainRows = aggregateRows(list.entries, 'perUserSubdomain');
  const allTables = [urlRows, domainRows, perUserSubdomainRows] as const;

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
    counts: [urlRows.length, domainRows.length, perUserSubdomainRows.length],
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

  let header: unknown;
  try {
    header = JSON.parse(textDecoder.decode(bytes.subarray(8, 8 + headerLen)));
  } catch {
    return null;
  }
  if (!isValidHeader(header)) return null;

  const reader = { pos: 8 + headerLen };
  const tables: DecodedTable[] = [];
  for (const count of header.counts) {
    const table = readTable(bytes, reader, count, header.sources.length, header.threats.length);
    if (!table) return null;
    tables.push(table);
  }
  if (reader.pos !== bytes.length) return null;

  const [urlTable, domainTable, perUserSubdomainTable] = tables;
  const index: MaliciousIndex = {
    byUrl: (matchKey) => lookupInTable(urlTable, matchKey, header),
    byDomain: (hostname) => lookupInTable(domainTable, hostname, header),
    byPerUserSubdomain: (hostname) => lookupInTable(perUserSubdomainTable, hostname, header),
  };

  return { sourceUpdatedAt: header.sourceUpdatedAt, index };
}

function aggregateRows(entries: readonly MaliciousList['entries'][number][], tableKey: keyof UrlIndexKeys): EncodedRow[] {
  const byKey = new Map<string, { key: string; sourceIdx: number; threatIdx: number; first: number; last: number }>();
  for (const entry of entries) {
    const key = urlIndexKeys(entry.url)?.[tableKey];
    if (!key) continue;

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

function lookupInTable(table: DecodedTable, key: string, header: IndexHeader): MaliciousHit[] {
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
      source: header.sources[meta[i] >>> 2],
      threat: header.threats[meta[i] & 0x03],
      firstSeen: new Date((header.baseMinute + firstOffset[i]) * MINUTE_MS).toISOString(),
      lastSeen: new Date((header.baseMinute + lastOffset[i]) * MINUTE_MS).toISOString(),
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
