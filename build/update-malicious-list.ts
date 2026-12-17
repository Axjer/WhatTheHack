/**
 * 每日更新惡意網址清單：抓取 URLhaus、OpenPhish 與 ThreatFox，整理後寫到：
 * - public/data/malicious-urls.json（保留完整網址，供下次更新透過 PREVIOUS_LIST_URL 沿用與計算保留期）
 * - public/data/malicious-index.bin（gzip 壓縮的 WTH1 二進位雜湊索引，供瀏覽器載入與比對）
 * - public/data/stats.json（筆數統計，供首頁數據卡使用）
 * 由部署 workflow 在 build 前執行（`npm run update-list`）。
 *
 * 環境變數：
 * - URLHAUS_AUTH_KEY：abuse.ch 的 Auth-Key（GitHub Secret）。URLhaus 與 ThreatFox 共用同一把；沒有時兩者都視為抓取失敗。
 * - PREVIOUS_LIST_URL：目前已部署的清單網址，作為「上一份清單」。沒有時改讀本機的輸出檔。
 *
 * 任何來源失敗都不會讓這個腳本失敗：失敗的來源沿用上一份清單，網站照常部署。
 */
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { listSources } from '../src/analysis/analyzeUrl.ts';
import { encodeMaliciousIndex } from '../src/data/maliciousIndexFile.ts';
import { decodeMaliciousList, encodeMaliciousList } from '../src/data/maliciousListFile.ts';
import type { StatsFile } from '../src/data/stats.ts';
import { fetchText, readPrevious } from './fetch.ts';
import { buildMaliciousList, uniqueUrlCount } from './malicious-list.ts';

const OUTPUT = new URL('../public/data/malicious-urls.json', import.meta.url);
/** 瀏覽器載入的二進位雜湊索引檔（預先以 gzip 壓縮，不依賴 CDN 對 .bin 的壓縮設定） */
const INDEX_OUTPUT = new URL('../public/data/malicious-index.bin', import.meta.url);
/** 首頁數據卡只讀這個小檔，不下載整份清單 */
const STATS_OUTPUT = new URL('../public/data/stats.json', import.meta.url);
/** URLhaus 的檔案大、下載速度不穩定，曾花超過 4 分鐘：每次最多等 8 分鐘，失敗再試一次（deploy.yml 的 job 上限 30 分鐘要容得下兩次） */
const URLHAUS_FETCH = { timeoutMs: 8 * 60_000, attempts: 2 };
const OPENPHISH_URL = 'https://openphish.com/feed.txt';
/** ThreatFox API（get_iocs 最多只能查近 7 天）；掉出的紀錄由 buildMaliciousList 保留 30 天 */
const THREATFOX_API_URL = 'https://threatfox-api.abuse.ch/api/v1/';

/** abuse.ch 的 Auth-Key（URLhaus 與 ThreatFox 共用，存在 URLHAUS_AUTH_KEY）；沒有設定時印出提醒並回傳 null */
function abuseChKey(label: string): string | null {
  const key = process.env.URLHAUS_AUTH_KEY?.trim();
  if (!key) console.warn(`${label}：沒有設定 URLHAUS_AUTH_KEY，沿用上一份清單`);
  return key || null;
}

/**
 * 抓 URLhaus 的 online.csv：目前仍在線上的惡意網址，不限收錄時間。
 * 不用 recent.csv（只收近 30 天新增）：超過 30 天但仍在散布惡意程式的網址會被漏掉（#32）。
 * 不印出網址：URLhaus 的網址含 Auth-Key（fetchText 只印標籤與狀態）。
 */
function fetchUrlhaus(): Promise<string | null> {
  const key = abuseChKey('URLhaus');
  if (!key) return Promise.resolve(null);
  const url = `https://urlhaus-api.abuse.ch/v2/files/exports/${encodeURIComponent(key)}/online.csv`;
  return fetchText('URLhaus', url, URLHAUS_FETCH);
}

/** ThreatFox 近 7 天的 IOC；金鑰放在 Auth-Key header（不印出） */
function fetchThreatFox(): Promise<string | null> {
  const key = abuseChKey('ThreatFox');
  if (!key) return Promise.resolve(null);
  return fetchText('ThreatFox', THREATFOX_API_URL, {
    method: 'POST',
    headers: { 'Auth-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'get_iocs', days: 7 }),
  });
}

/** 格式由 decodeMaliciousList 檢查（含改版前的舊格式） */
const isJson = (_value: unknown): _value is unknown => true;

const [urlhausCsv, openphishText, threatfoxJson, previousFile] = await Promise.all([
  fetchUrlhaus(),
  fetchText('OpenPhish', OPENPHISH_URL),
  fetchThreatFox(),
  readPrevious('上一份清單', process.env.PREVIOUS_LIST_URL, OUTPUT, isJson),
]);

const previous = decodeMaliciousList(previousFile);
const now = new Date();
const list = buildMaliciousList({ urlhausCsv, openphishText, threatfoxJson, previous, now });

if (!list) {
  console.warn('所有來源都失敗，也沒有上一份清單：保留現有檔案，不覆蓋');
} else {
  await writeFile(OUTPUT, `${JSON.stringify(encodeMaliciousList(list))}\n`);
  const indexBytes = gzipSync(encodeMaliciousIndex(list), { level: 9 });
  await writeFile(INDEX_OUTPUT, indexBytes);
  const stats: StatsFile = { maliciousUrlCount: uniqueUrlCount(list) };
  await writeFile(STATS_OUTPUT, `${JSON.stringify(stats)}\n`);
  console.log(
    `惡意網址清單：共 ${list.entries.length} 筆紀錄（不重複的網址 ${stats.maliciousUrlCount} 個），二進位索引 ${(indexBytes.length / 1024 / 1024).toFixed(2)} MB`,
  );
  for (const source of listSources) {
    const count = list.entries.filter((entry) => entry.source === source).length;
    const updatedAt = list.sourceUpdatedAt[source];
    // 沒更新到的來源（抓不到、錯誤頁或資料殘缺）沿用上一份：標出來，方便在 Actions 的 log 裡看到
    const updated = updatedAt === now.toISOString();
    const note = updated ? '' : '（這次沒有更新，沿用上一份）';
    const line = `${source}：${count} 筆，更新於 ${updatedAt ?? '（從未成功更新）'}${note}`;
    console.log(`- ${line}`);
    // 部署照樣成功，只看結果不會發現：在 Actions 的執行頁面顯示警告
    if (!updated && process.env.GITHUB_ACTIONS) console.log(`::warning title=惡意網址清單::${line}`);
  }
}
