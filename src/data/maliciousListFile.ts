// 帶 .ts 副檔名：每日資料整理腳本用 Node 直接執行時也會載入這個模組
import type { ListSource, MaliciousEntry, MaliciousList, Threat } from '../analysis/analyzeUrl.ts';

/**
 * 惡意網址清單的存檔格式（malicious-urls.json）：同一來源、同一威脅類型的紀錄放在同一組，每個欄位各存成一個陣列，
 * 不必每筆重複鍵名與來源；時間存成 1970 年起的分鐘數。比每筆一個物件小約一半（#34）。
 */
type EntryGroup = {
  source: ListSource;
  threat: Threat;
  urls: string[];
  /** 與 urls 一一對應 */
  firstSeen: number[];
  lastSeen: number[];
};
export type MaliciousListFile = {
  sourceUpdatedAt: MaliciousList['sourceUpdatedAt'];
  groups: EntryGroup[];
};

const MINUTE_MS = 60_000;

export function encodeMaliciousList(list: MaliciousList): MaliciousListFile {
  const groups = new Map<string, EntryGroup>();
  for (const { url, source, threat, firstSeen, lastSeen } of list.entries) {
    const key = `${source} ${threat}`;
    let group = groups.get(key);
    if (!group) {
      group = { source, threat, urls: [], firstSeen: [], lastSeen: [] };
      groups.set(key, group);
    }
    group.urls.push(url);
    group.firstSeen.push(Math.floor(Date.parse(firstSeen) / MINUTE_MS));
    group.lastSeen.push(Math.floor(Date.parse(lastSeen) / MINUTE_MS));
  }
  return { sourceUpdatedAt: list.sourceUpdatedAt, groups: [...groups.values()] };
}

/**
 * 還原成惡意網址清單；格式不對時回傳 null。
 * 也接受改版前的格式（每筆一個物件的 entries）：改版後第一次更新時，線上的上一份還是舊格式。
 */
export function decodeMaliciousList(value: unknown): MaliciousList | null {
  if (!isObject(value) || !isObject(value.sourceUpdatedAt)) return null;
  const sourceUpdatedAt = value.sourceUpdatedAt as MaliciousList['sourceUpdatedAt'];
  if (Array.isArray(value.entries)) return { sourceUpdatedAt, entries: value.entries as MaliciousEntry[] };
  if (!Array.isArray(value.groups) || !value.groups.every(isGroup)) return null;

  // 很多筆紀錄的時間相同：換算過的記下來，十幾萬筆時省下大部分時間
  const isoByMinute = new Map<number, string>();
  const toIso = (minute: number): string => {
    let iso = isoByMinute.get(minute);
    if (iso === undefined) {
      iso = new Date(minute * MINUTE_MS).toISOString();
      isoByMinute.set(minute, iso);
    }
    return iso;
  };
  const entries: MaliciousEntry[] = [];
  for (const { source, threat, urls, firstSeen, lastSeen } of value.groups) {
    for (let i = 0; i < urls.length; i++) {
      entries.push({ url: urls[i], source, threat, firstSeen: toIso(firstSeen[i]), lastSeen: toIso(lastSeen[i]) });
    }
  }
  return { sourceUpdatedAt, entries };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isGroup(value: unknown): value is EntryGroup {
  if (!isObject(value) || !Array.isArray(value.urls)) return false;
  const { urls } = value;
  const isTimes = (times: unknown) =>
    Array.isArray(times) && times.length === urls.length && times.every((time) => Number.isInteger(time));
  return isTimes(value.firstSeen) && isTimes(value.lastSeen);
}
