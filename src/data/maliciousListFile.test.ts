// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { MaliciousList } from '../analysis/analyzeUrl';
import { decodeMaliciousList, encodeMaliciousList } from './maliciousListFile';

const list: MaliciousList = {
  sourceUpdatedAt: { URLhaus: '2026-12-10T22:01:58.666Z', OpenPhish: null, ThreatFox: null },
  entries: [
    {
      url: 'http://a.example/x',
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: '2026-11-18T08:00:00.000Z',
      lastSeen: '2026-11-19T10:23:00.000Z',
    },
    {
      url: 'http://b.example',
      source: 'OpenPhish',
      threat: 'phishing',
      firstSeen: '2026-11-20T00:00:00.000Z',
      lastSeen: '2026-11-20T00:00:00.000Z',
    },
  ],
};

/** 存檔再讀回來（經過 JSON，與實際使用相同） */
const roundTrip = (value: MaliciousList) => decodeMaliciousList(JSON.parse(JSON.stringify(encodeMaliciousList(value))));

describe('惡意網址清單的存檔格式', () => {
  it('存檔再讀回來，內容不變', () => {
    expect(roundTrip(list)).toEqual(list);
  });

  it('紀錄的時間精確到分，更新時間不變', () => {
    const [entry] = list.entries;
    const decoded = roundTrip({ ...list, entries: [{ ...entry, lastSeen: '2026-11-19T10:23:45.678Z' }] });
    expect(decoded?.entries[0].lastSeen).toBe('2026-11-19T10:23:00.000Z');
    expect(decoded?.sourceUpdatedAt.URLhaus).toBe('2026-12-10T22:01:58.666Z');
  });

  it('讀得懂改版前的格式：改版後第一次更新時，線上的上一份還是舊格式', () => {
    expect(decodeMaliciousList(JSON.parse(JSON.stringify(list)))).toEqual(list);
  });

  it.each([
    ['null', null],
    ['沒有紀錄', { sourceUpdatedAt: {} }],
    ['沒有更新時間', { groups: [] }],
    [
      '欄位長度不一致',
      { sourceUpdatedAt: {}, groups: [{ source: 'URLhaus', threat: 'malware', urls: ['http://a.example'], firstSeen: [], lastSeen: [1] }] },
    ],
  ])('格式不對（%s）→ null', (_, value) => {
    expect(decodeMaliciousList(value)).toBeNull();
  });
});
