// 帶 .ts 副檔名：每日資料整理腳本用 Node 直接執行時也會載入這個模組
import { perUserSubdomainPlatforms, sharedPlatforms } from './sharedPlatforms.ts';
import { urlShorteners } from './urlShorteners.ts';

/** 惡意網址清單的來源（每日由 GitHub Actions 合併） */
export const listSources = ['URLhaus', 'OpenPhish', 'ThreatFox'] as const;
export type ListSource = (typeof listSources)[number];

/** 來源標記的威脅類型；陣列順序即顯示順序 */
export const threats = ['phishing', 'malware'] as const;
export type Threat = (typeof threats)[number];

/** 惡意網址清單的一筆紀錄；時間為 ISO 8601 */
export type MaliciousEntry = {
  url: string;
  source: ListSource;
  threat: Threat;
  firstSeen: string;
  lastSeen: string;
};

/** 隨網站部署的惡意網址清單檔（每日由 build/update-malicious-list.ts 產生） */
export type MaliciousList = {
  /** 每個來源最近一次成功更新的時間（ISO 8601）；從未成功為 null */
  sourceUpdatedAt: Record<ListSource, string | null>;
  entries: MaliciousEntry[];
};

/** 比對命中後的紀錄資訊（不含網址本身，供二進位雜湊索引使用） */
export type MaliciousHit = Omit<MaliciousEntry, 'url'>;

/** 惡意網址清單的比對索引介面：可由原始陣列建立，或從二進位雜湊索引檔直接解碼 */
export type MaliciousIndex = {
  byUrl(matchKey: string): readonly MaliciousHit[];
  byDomain(hostname: string): readonly MaliciousHit[];
  byPerUserSubdomain(hostname: string): readonly MaliciousHit[];
};

/** 單一網址在建立比對索引時要寫入的三種鍵（完整網址、非共用網域、單人子網域） */
export type UrlIndexKeys = {
  url: string;
  domain: string | null;
  perUserSubdomain: string | null;
};

/** 載入到瀏覽器的惡意網址清單（含各來源更新時間與比對索引） */
export type IndexedMaliciousList = {
  sourceUpdatedAt: MaliciousList['sourceUpdatedAt'];
  index: MaliciousIndex;
};

/** 判定結果（見 GLOSSARY.md） */
export type Verdict = 'known-malicious' | 'suspicious' | 'no-record';

/** 三項警訊（見 GLOSSARY.md）：直接使用 IP 位址、短網址服務、網址中含 @ */
export type WarningSign = 'ip-address' | 'url-shortener' | 'at-sign';

/** 在惡意網址清單中相符的方式；null 表示不在清單中 */
export type ListMatch = 'full-url' | 'domain' | null;

export type SourceResult = { source: ListSource; hit: boolean; lastSeen: string | null };

export type UrlAnalysis = {
  status: 'analyzed';
  verdict: Verdict;
  match: ListMatch;
  /** 網域屬於共用平台：只比對完整網址 */
  sharedPlatform: boolean;
  /** 同一個網域有網址被收錄（共用平台只在整個子網域被收錄時為 true；短網址一律為 false） */
  domainReported: boolean;
  /** 正規化後的網址：小寫、去除 `www.`、補 scheme、去除結尾 `/` */
  normalizedUrl: string;
  /** defang 後的網址，畫面上一律顯示這個 */
  defangedUrl: string;
  /** 網址拆解；網域已 defang，路徑含查詢字串 */
  parts: { protocol: 'http' | 'https'; host: string; path: string };
  /** 每個來源是否命中，依 listSources 的順序 */
  sources: SourceResult[];
  /** 命中紀錄標記的威脅類型，依 threats 的順序 */
  threats: Threat[];
  /** 符合的警訊，依 IP 位址、短網址、@ 的順序；已知惡意時也會列出 */
  warningSigns: WarningSign[];
  firstSeen: string | null;
  lastSeen: string | null;
};

/** 整個輸入不是單一網址：畫面顯示「請輸入網址」，不給燈號 */
export type AnalysisResult = { status: 'not-url' } | UrlAnalysis;

/**
 * 網址分析模組的唯一入口：驗證輸入、正規化、與惡意網址清單比對、檢查警訊並給出判定結果。
 * 判定順序：惡意網址清單 → 警訊 → 查無紀錄。
 * 純函式，全部在瀏覽器內完成，不發出任何網路請求。
 */
export function analyzeUrl(
  input: string,
  maliciousList: readonly MaliciousEntry[] | MaliciousIndex,
): AnalysisResult {
  const url = parseSingleUrl(input);
  if (!url) return { status: 'not-url' };

  const sharedPlatform = isUnder(url.hostname, sharedPlatforms);
  const shortener = isUnder(url.hostname, urlShorteners);
  const index = Array.isArray(maliciousList) ? indexOf(maliciousList) : (maliciousList as MaliciousIndex);
  const urlHits = index.byUrl(url.matchKey);
  const domainHits = domainHitsOf(url.hostname, index, { sharedPlatform, shortener });
  const match: ListMatch = urlHits.length ? 'full-url' : domainHits.length ? 'domain' : null;
  const hits = urlHits.length ? urlHits : domainHits;
  const warningSigns = warningSignsOf(url, shortener);

  return {
    status: 'analyzed',
    verdict: match ? 'known-malicious' : warningSigns.length ? 'suspicious' : 'no-record',
    match,
    sharedPlatform,
    domainReported: domainHits.length > 0,
    normalizedUrl: url.normalized,
    defangedUrl: url.defanged,
    parts: url.parts,
    sources: listSources.map((source) => {
      const fromSource = hits.filter((entry) => entry.source === source);
      return { source, hit: fromSource.length > 0, lastSeen: latest(fromSource.map((entry) => entry.lastSeen)) };
    }),
    threats: threats.filter((threat) => hits.some((entry) => entry.threat === threat)),
    warningSigns,
    firstSeen: earliest(hits.map((entry) => entry.firstSeen)),
    lastSeen: latest(hits.map((entry) => entry.lastSeen)),
  };
}

/** 正規化單一網址（小寫、去除 `www.`、補 scheme、去除結尾 `/`）；不是單一網址時回傳 null */
export function normalizeUrl(input: string): string | null {
  return parseSingleUrl(input)?.normalized ?? null;
}

/**
 * 比對完整網址時用的鍵：不含 scheme 與網域前的 `user@`，網址分析把鍵相同的網址視為同一個。
 * 不是單一網址時回傳 null。
 */
export function urlMatchKey(input: string): string | null {
  return parseSingleUrl(input)?.matchKey ?? null;
}

/**
 * 取得單一網址在比對索引中對應的三種鍵（完整網址、非共用平台網域、單人子網域）。
 * 供陣列索引與二進位雜湊索引共用同一套分類規則，避免編碼與查詢邏輯漂移。
 */
export function urlIndexKeys(input: string): UrlIndexKeys | null {
  const url = parseSingleUrl(input);
  if (!url) return null;
  const shortener = isUnder(url.hostname, urlShorteners);
  const sharedPlatform = isUnder(url.hostname, sharedPlatforms);
  const domain = !shortener && !sharedPlatform ? url.hostname : null;
  const perUserSubdomain =
    !shortener &&
    sharedPlatform &&
    url.matchKey === url.hostname &&
    perUserSubdomainPlatforms.some((platform) => url.hostname.endsWith(`.${platform}`))
      ? url.hostname
      : null;
  return { url: url.matchKey, domain, perUserSubdomain };
}

/**
 * 以網域相符的紀錄。
 * - 短網址：任何人都能建立網址，只比對完整網址。
 * - 共用平台：只比對完整網址；例外是子網域一人一個的平台（perUserSubdomainPlatforms），
 *   且被收錄的是某個使用者的整個子網域（只有網域、沒有路徑，例如 ThreatFox 的 scam-shop.pages.dev）。
 *   平台本身（pages.dev）不適用，免得整個平台都變成惡意。
 */
function domainHitsOf(
  hostname: string,
  index: MaliciousIndex,
  { sharedPlatform, shortener }: { sharedPlatform: boolean; shortener: boolean },
): readonly MaliciousHit[] {
  if (shortener) return [];
  if (!sharedPlatform) return index.byDomain(hostname);
  const perUserSubdomain = perUserSubdomainPlatforms.some((platform) => hostname.endsWith(`.${platform}`));
  return perUserSubdomain ? index.byPerUserSubdomain(hostname) : [];
}

function warningSignsOf(url: ParsedUrl, shortener: boolean): WarningSign[] {
  const signs: WarningSign[] = [];
  if (isIpHost(url.hostname)) signs.push('ip-address');
  if (shortener) signs.push('url-shortener');
  // 只看網域前的 @（user@host）：瀏覽器會忽略 @ 前面的文字，路徑裡的 @ 不影響連到哪裡
  if (url.hasUserinfo) signs.push('at-sign');
  return signs;
}

function earliest(times: string[]): string | null {
  return times.length ? times.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
}

function latest(times: string[]): string | null {
  return times.length ? times.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)) : null;
}

type ParsedUrl = {
  hostname: string;
  normalized: string;
  /** 比對完整網址用：不含 scheme，讓 http 與 https 視為同一個網址 */
  matchKey: string;
  defanged: string;
  parts: UrlAnalysis['parts'];
  /** 網域前有 user@ */
  hasUserinfo: boolean;
};

/** 已 defang 的寫法：hxxp、[.]、(.)、{.}、[:]、[dot] */
const DEFANGED = /hxxps?|\[\.\]|\(\.\)|\{\.\}|\[:\]|\[dot\]/i;
const SCHEME = /^([a-z][a-z0-9+.-]*):\/\//i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HAN = /\p{Script=Han}/u;

/** 整個輸入（去除前後空白）必須是單一 http(s) 網址，否則回傳 null */
function parseSingleUrl(input: string): ParsedUrl | null {
  const text = input.trim();
  // 空白（含換行）代表是一段訊息或多個網址
  if (!text || /\s/.test(text) || DEFANGED.test(text)) return null;

  const scheme = SCHEME.exec(text)?.[1].toLowerCase();
  if (scheme !== undefined && scheme !== 'http' && scheme !== 'https') return null;
  const withScheme = scheme ? text : `http://${text}`;

  // 先檢查原文的 authority：URL 解析器會把 3.14 之類的字串「修正」成 IP
  const authority = /^[^:]+:\/\/([^/?#]*)/.exec(withScheme)?.[1] ?? '';
  // 沒有 scheme 卻有 @：是 email，不是網址
  if (!scheme && authority.includes('@')) return null;
  const rawHost = authority.slice(authority.lastIndexOf('@') + 1);
  // 結尾是冒號（埠號空白）：多半是兩個網址黏在一起，如 a.comhttps://b.com
  if (rawHost.endsWith(':')) return null;
  if (!isValidRawHost(rawHost.replace(/:\d+$/, ''))) return null;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (!isValidHostname(url.hostname)) return null;

  const protocol = url.protocol === 'https:' ? 'https' : 'http';
  const hostname = url.hostname.replace(/^www\./, '');
  const userinfo = (url.username ? `${url.username}${url.password ? `:${url.password}` : ''}@` : '').toLowerCase();
  const host = url.port ? `${hostname}:${url.port}` : hostname;
  const path = `${url.pathname.replace(/\/+$/, '')}${url.search}${url.hash}`.toLowerCase();
  const defangedHost = host.replaceAll('.', '[.]');

  return {
    hostname,
    normalized: `${protocol}://${userinfo}${host}${path}`,
    // 不含 user@：瀏覽器實際連到的網址不包括 @ 前面的文字
    matchKey: `${host}${path}`,
    defanged: `${protocol.replace('http', 'hxxp')}://${userinfo}${defangedHost}${path}`,
    parts: { protocol, host: defangedHost, path: path || '/' },
    hasUserinfo: userinfo !== '',
  };
}

/** 原文的主機名稱：純數字時必須是完整的 IPv4；同一段不能中文和英數字黏在一起（例如「看這個evil.com」） */
function isValidRawHost(rawHost: string): boolean {
  if (rawHost.startsWith('[')) return true; // IPv6，交給 URL 解析器
  if (/^[\d.]+$/.test(rawHost)) return isIpv4(rawHost);
  return rawHost.split('.').every((label) => !(HAN.test(label) && /[a-z0-9]/i.test(label)));
}

/** 解析後的主機名稱：IPv4、IPv6，或至少兩段、最後一段是字母（或 Punycode）的網域 */
function isValidHostname(hostname: string): boolean {
  if (isIpHost(hostname)) return true;
  const labels = hostname.split('.');
  if (labels.length < 2 || labels.some((label) => !/^[a-z0-9-]+$/.test(label))) return false;
  return /^([a-z]{2,}|xn--[a-z0-9-]+)$/.test(labels[labels.length - 1]);
}

/** 解析後的主機名稱是 IP 位址（IPv4，或以 [ 開頭的 IPv6） */
function isIpHost(hostname: string): boolean {
  return hostname.startsWith('[') || isIpv4(hostname);
}

function isIpv4(text: string): boolean {
  const octets = IPV4.exec(text);
  return !!octets && octets.slice(1).every((octet) => Number(octet) <= 255);
}

/** hostname 是清單中的某個網域，或是它的子網域 */
function isUnder(hostname: string, domains: readonly string[]): boolean {
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/** 惡意網址清單的比對索引；同一份陣列只建一次 */
const indexCache = new WeakMap<readonly MaliciousEntry[], MaliciousIndex>();

function indexOf(list: readonly MaliciousEntry[]): MaliciousIndex {
  let index = indexCache.get(list);
  if (!index) {
    const byUrl = new Map<string, MaliciousEntry[]>();
    const byDomain = new Map<string, MaliciousEntry[]>();
    const byPerUserSubdomain = new Map<string, MaliciousEntry[]>();
    for (const entry of list) {
      const keys = urlIndexKeys(entry.url);
      if (!keys) continue;
      push(byUrl, keys.url, entry);
      if (keys.domain) push(byDomain, keys.domain, entry);
      if (keys.perUserSubdomain) push(byPerUserSubdomain, keys.perUserSubdomain, entry);
    }
    index = {
      byUrl: (matchKey) => byUrl.get(matchKey) ?? [],
      byDomain: (hostname) => byDomain.get(hostname) ?? [],
      byPerUserSubdomain: (hostname) => byPerUserSubdomain.get(hostname) ?? [],
    };
    indexCache.set(list, index);
  }
  return index;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}
