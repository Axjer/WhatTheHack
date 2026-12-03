import {
  listSources,
  normalizeUrl,
  urlMatchKey,
  type ListSource,
  type MaliciousEntry,
  type MaliciousList,
} from '../src/analysis/analyzeUrl.ts';
import { DAY_MS, STALE_AFTER_MS } from '../src/time.ts';

/**
 * 掉出今天的資料後，從最後發現起再保留多久才真正移除。
 * - OpenPhish：feed 只列出目前仍活著的網址，掉出今天 feed 不代表立刻失效，保留 7 天。
 * - ThreatFox：API 只給近 7 天新增的紀錄，也沒有「是否仍在線上」的狀態，保留 30 天。
 * - URLhaus 已用 url_status 判斷是否在線：掉出就移除。
 */
const RETENTION_MS: Record<ListSource, number> = {
  URLhaus: 0,
  OpenPhish: 7 * DAY_MS,
  ThreatFox: 30 * DAY_MS,
};

type BuildInput = {
  /** URLhaus 的 CSV 原始文字；null 或省略表示抓取失敗 */
  urlhausCsv?: string | null;
  /** OpenPhish 免費版的純文字（每行一個網址）；null 或省略表示抓取失敗 */
  openphishText?: string | null;
  /** ThreatFox API（get_iocs）回傳的 JSON 原始文字；null 或省略表示抓取失敗 */
  threatfoxJson?: string | null;
  /** 上一份清單；抓取失敗時保留其中該來源的紀錄 */
  previous: MaliciousList | null;
  now: Date;
};

/**
 * 每日資料整理模組：把各來源的原始文字合併、去重、正規化成惡意網址清單。
 * 純函式，不連網；抓取與寫檔由 update-malicious-list.ts 負責。
 */
export function buildMaliciousList({
  urlhausCsv = null,
  openphishText = null,
  threatfoxJson = null,
  previous,
  now,
}: BuildInput): MaliciousList | null {
  const time = now.toISOString();
  const freshBySource: Record<ListSource, MaliciousEntry[]> = {
    URLhaus: fromUrlhaus(urlhausCsv ?? '', time),
    OpenPhish: fromOpenPhish(openphishText ?? '', time),
    ThreatFox: fromThreatFox(threatfoxJson ?? '', time),
  };
  const previousEntries = previous?.entries ?? [];
  const previousBySource = Object.fromEntries(
    listSources.map((source) => [source, previousEntries.filter((entry) => entry.source === source)]),
  ) as Record<ListSource, MaliciousEntry[]>;
  // 抓不到、解析不出任何網址（例如拿到錯誤頁）或資料殘缺都算失敗：不能讓這個來源變成空的或被殘缺的資料取代
  const previousUpdatedAt = (source: ListSource) => previous?.sourceUpdatedAt[source] ?? null;
  const succeeded = listSources.filter(
    (source) =>
      freshBySource[source].length > 0 &&
      !looksTruncated(source, freshBySource[source], previousBySource[source], previousUpdatedAt(source), now),
  );
  if (!succeeded.length && !previous) return null;

  /** 有保留期的來源：最後發現還在保留期內 */
  const withinRetention = (source: ListSource, entry: MaliciousEntry) =>
    now.getTime() - Date.parse(entry.lastSeen) <= RETENTION_MS[source];

  const entries: MaliciousEntry[] = [];
  const sourceUpdatedAt = {} as MaliciousList['sourceUpdatedAt'];
  for (const source of listSources) {
    const fresh = freshBySource[source];
    const previousOfSource = previousBySource[source];
    if (succeeded.includes(source)) {
      const freshKeys = new Set(fresh.map(keyOf));
      const carried = previousOfSource.filter(
        (entry) =>
          // 今天的資料裡還在：一起去重，沿用較早的首次發現時間（OpenPhish 不提供時間）
          freshKeys.has(keyOf(entry)) ||
          // 掉出今天的資料，但還在保留期內：原本的發現時間不變
          withinRetention(source, entry),
      );
      pushAll(entries, fresh);
      pushAll(entries, carried);
      sourceUpdatedAt[source] = time;
    } else {
      // 失敗的來源沿用上一份的紀錄與更新時間；有保留期的來源照樣移除超過保留期的紀錄，
      // 免得連續抓不到（例如金鑰過期）時，很久以前的紀錄一直被判為已知惡意。沒有保留期的 URLhaus 整份沿用
      pushAll(
        entries,
        RETENTION_MS[source] > 0 ? previousOfSource.filter((entry) => withinRetention(source, entry)) : previousOfSource,
      );
      sourceUpdatedAt[source] = previousUpdatedAt(source);
    }
  }

  const merged = dedupe(entries);
  merged.sort((a, b) => a.url.localeCompare(b.url) || a.source.localeCompare(b.source));
  return { sourceUpdatedAt, entries: merged };
}

/**
 * 清單裡不重複的網址數（首頁數據卡的「已知惡意網址」）。
 * 清單的每一筆是「來源＋網址」，同一個網址被多個來源收錄（例如 URLhaus 與 ThreatFox）只算一筆；
 * 「同一個」與網址分析的比對相同：不分 http／https，也不看網域前的 user@。
 */
export function uniqueUrlCount(list: MaliciousList): number {
  return new Set(list.entries.map((entry) => urlMatchKey(entry.url) ?? entry.url)).size;
}

/** 上一份至少有這麼多筆才檢查資料是否殘缺：筆數少時自然波動大 */
const TRUNCATION_CHECK_MIN_PREVIOUS = 1000;
/** 今天的筆數不到上一份的這個比例，就視為殘缺 */
const TRUNCATION_RATIO = 0.1;


/**
 * 今天的資料看起來殘缺（例如只拿到幾列的錯誤回應）：筆數驟減到不到上一份的 10%。
 * - 只檢查沒有保留期的來源（URLhaus）：有保留期的來源，掉出今天資料的紀錄本來就會留下來，殘缺也不會清空清單。
 * - 上一份已過期（超過 STALE_AFTER_MS，與網址分析頁的過期提醒相同的 48 小時）就不再檢查：筆數是真的大幅減少時，最多沿用兩天就接受新資料，不會永遠卡在舊清單
 *   （這段期間網址分析頁會顯示過期提醒）。
 */
function looksTruncated(
  source: ListSource,
  fresh: MaliciousEntry[],
  previousOfSource: MaliciousEntry[],
  previousUpdatedAt: string | null,
  now: Date,
): boolean {
  if (RETENTION_MS[source] > 0 || previousOfSource.length < TRUNCATION_CHECK_MIN_PREVIOUS) return false;
  if (!previousUpdatedAt || now.getTime() - Date.parse(previousUpdatedAt) > STALE_AFTER_MS) return false;
  return fresh.length < previousOfSource.length * TRUNCATION_RATIO;
}

/**
 * 逐筆加入陣列，取代 `target.push(...source)`：來源數量很大時（URLhaus 動輒十萬筆），
 * 展開運算子會把整個陣列當成呼叫參數，超過引擎對參數數量的上限而丟出
 * RangeError: Maximum call stack size exceeded。
 */
function pushAll<T>(target: T[], source: readonly T[]): void {
  for (const item of source) target.push(item);
}

/** 同一來源的同一網址視為同一筆紀錄 */
function keyOf(entry: MaliciousEntry): string {
  return `${entry.source} ${entry.url}`;
}

/** 同一來源的同一網址只留一筆：首次發現取最早、最後發現取最晚 */
function dedupe(entries: MaliciousEntry[]): MaliciousEntry[] {
  const byKey = new Map<string, MaliciousEntry>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const seen = byKey.get(key);
    byKey.set(
      key,
      seen
        ? {
            ...seen,
            firstSeen: entry.firstSeen < seen.firstSeen ? entry.firstSeen : seen.firstSeen,
            lastSeen: entry.lastSeen > seen.lastSeen ? entry.lastSeen : seen.lastSeen,
          }
        : entry,
    );
  }
  return [...byKey.values()];
}

function fromOpenPhish(text: string, time: string): MaliciousEntry[] {
  const entries: MaliciousEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const url = normalizeUrl(line);
    if (url) entries.push({ url, source: 'OpenPhish', threat: 'phishing', firstSeen: time, lastSeen: time });
  }
  return entries;
}

/** URLhaus CSV 的欄位（檔案開頭的 `# id,dateadded,...` 註解列會覆蓋這個預設順序） */
const URLHAUS_COLUMNS = ['id', 'dateadded', 'url', 'url_status', 'last_online', 'threat', 'tags', 'urlhaus_link', 'reporter'];

function fromUrlhaus(csv: string, time: string): MaliciousEntry[] {
  let columns = URLHAUS_COLUMNS;
  const entries: MaliciousEntry[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (line.startsWith('#')) {
      const header = line.slice(1).trim();
      if (header.startsWith('id,')) columns = header.split(',');
      continue;
    }
    const fields = parseCsvLine(line);
    const row = Object.fromEntries(columns.map((column, i) => [column, fields[i] ?? '']));
    // 只收目前仍在線上的網址：已下線的網址點了也不會中毒，且能讓清單保持精簡
    if (row.url_status !== 'online') continue;
    const url = normalizeUrl(row.url);
    if (!url) continue;
    entries.push({
      url,
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: utcTime(row.dateadded) ?? time,
      lastSeen: utcTime(row.last_online) ?? time,
    });
  }
  return entries;
}

/** ThreatFox 的信心度（0–100）至少要這麼高才收：清單裡的網址會被判定為已知惡意，寧可漏掉也不要誤判 */
const THREATFOX_MIN_CONFIDENCE = 50;

type ThreatFoxIoc = {
  ioc?: unknown;
  ioc_type?: unknown;
  confidence_level?: unknown;
  first_seen?: unknown;
};

/**
 * ThreatFox get_iocs 的 JSON：只收網址與網域（IP:port 與檔案雜湊不是使用者會收到的連結）。
 * 最後發現為這次更新：API 還列著就代表仍被通報，掉出後的 30 天保留期從這裡起算
 * （ThreatFox 的 last_seen 常是 null，用它會讓保留期提早結束）。
 */
function fromThreatFox(json: string, time: string): MaliciousEntry[] {
  let response: { query_status?: unknown; data?: unknown } | null;
  try {
    response = JSON.parse(json) as typeof response;
  } catch {
    return [];
  }
  // 官方文件沒寫錯誤回應長什麼樣：狀態不是 ok 就一律當成失敗，不看 data
  if (response?.query_status !== 'ok') return [];
  const data = response.data;
  if (!Array.isArray(data)) return [];
  const entries: MaliciousEntry[] = [];
  for (const ioc of data as ThreatFoxIoc[]) {
    if (ioc.ioc_type !== 'url' && ioc.ioc_type !== 'domain') continue;
    if (typeof ioc.confidence_level !== 'number' || ioc.confidence_level < THREATFOX_MIN_CONFIDENCE) continue;
    const url = typeof ioc.ioc === 'string' ? normalizeUrl(ioc.ioc) : null;
    if (!url) continue;
    entries.push({ url, source: 'ThreatFox', threat: 'malware', firstSeen: utcTime(ioc.first_seen) ?? time, lastSeen: time });
  }
  return entries;
}

/** abuse.ch 的時間是 UTC 的 `YYYY-MM-DD HH:MM:SS`（ThreatFox 結尾多一個 ` UTC`） */
function utcTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/ UTC$/, '');
  const date = new Date(`${text.replace(' ', 'T')}Z`);
  return text && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

/** 解析一列 CSV：欄位可用雙引號包住（內含逗號），`""` 代表一個雙引號 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}
