// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { MaliciousList } from '../analysis/analyzeUrl';
import { decodeMaliciousIndex, encodeMaliciousIndex, sha256Hash64 } from './maliciousIndexFile';

const updatedAt: MaliciousList['sourceUpdatedAt'] = {
  URLhaus: '2026-12-10T22:01:58.666Z',
  OpenPhish: '2026-12-10T22:00:00.000Z',
  ThreatFox: null,
};

const roundTrip = (list: MaliciousList) => decodeMaliciousIndex(encodeMaliciousIndex(list));

describe('惡意網址清單的二進位雜湊索引格式', () => {
  it('編碼再解碼後保留更新時間，並能查到完整網址的命中資訊（時間精確到分）', () => {
    const decoded = roundTrip({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'https://evil.example/login',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-18T08:00:12.345Z',
          lastSeen: '2026-11-19T10:23:45.678Z',
        },
      ],
    });

    expect(decoded).not.toBeNull();
    expect(decoded!.sourceUpdatedAt).toEqual(updatedAt);
    expect(decoded!.index.byUrl('evil.example/login')).toEqual([
      {
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-18T08:00:00.000Z',
        lastSeen: '2026-11-19T10:23:00.000Z',
      },
    ]);
    expect(decoded!.index.byUrl('clean.example/login')).toEqual([]);
  });

  it('同一個網址被多個來源收錄，或 http／https 都有紀錄時，完整保留各來源並彙整最早與最晚時間', () => {
    const decoded = roundTrip({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'http://evil.example/pay',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-10T08:00:00.000Z',
          lastSeen: '2026-11-12T08:00:00.000Z',
        },
        {
          url: 'https://evil.example/pay',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-11T08:00:00.000Z',
          lastSeen: '2026-11-18T09:30:00.000Z',
        },
        {
          url: 'https://evil.example/pay',
          source: 'OpenPhish',
          threat: 'phishing',
          firstSeen: '2026-11-14T00:00:00.000Z',
          lastSeen: '2026-11-15T00:00:00.000Z',
        },
      ],
    })!;

    expect(decoded.index.byUrl('evil.example/pay')).toEqual([
      {
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-10T08:00:00.000Z',
        lastSeen: '2026-11-18T09:30:00.000Z',
      },
      {
        source: 'OpenPhish',
        threat: 'phishing',
        firstSeen: '2026-11-14T00:00:00.000Z',
        lastSeen: '2026-11-15T00:00:00.000Z',
      },
    ]);
  });

  it('網域表只收非共用平台與非短網址，並彙整同一網域底下多筆網址的時間', () => {
    const decoded = roundTrip({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'https://evil.example/a',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-01T00:00:00.000Z',
          lastSeen: '2026-11-05T00:00:00.000Z',
        },
        {
          url: 'https://evil.example/b',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-03T00:00:00.000Z',
          lastSeen: '2026-11-20T00:00:00.000Z',
        },
        {
          url: 'https://drive.google.com/file/d/evil/view',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-10T00:00:00.000Z',
          lastSeen: '2026-11-10T00:00:00.000Z',
        },
        {
          url: 'https://bit.ly/evil123',
          source: 'OpenPhish',
          threat: 'phishing',
          firstSeen: '2026-11-10T00:00:00.000Z',
          lastSeen: '2026-11-10T00:00:00.000Z',
        },
      ],
    })!;

    expect(decoded.index.byDomain('evil.example')).toEqual([
      {
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-01T00:00:00.000Z',
        lastSeen: '2026-11-20T00:00:00.000Z',
      },
    ]);
    expect(decoded.index.byDomain('drive.google.com')).toEqual([]);
    expect(decoded.index.byDomain('bit.ly')).toEqual([]);
  });

  it('單人子網域表只收錄沒有路徑與埠號的整個子網域，不收平台根網域或帶路徑的網址', () => {
    const decoded = roundTrip({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'http://scam-shop.pages.dev',
          source: 'ThreatFox',
          threat: 'malware',
          firstSeen: '2026-11-01T00:00:00.000Z',
          lastSeen: '2026-11-15T00:00:00.000Z',
        },
        {
          url: 'https://other-shop.pages.dev/login',
          source: 'OpenPhish',
          threat: 'phishing',
          firstSeen: '2026-11-01T00:00:00.000Z',
          lastSeen: '2026-11-15T00:00:00.000Z',
        },
        {
          url: 'https://pages.dev',
          source: 'ThreatFox',
          threat: 'malware',
          firstSeen: '2026-11-01T00:00:00.000Z',
          lastSeen: '2026-11-15T00:00:00.000Z',
        },
        {
          url: 'https://drive.google.com',
          source: 'ThreatFox',
          threat: 'malware',
          firstSeen: '2026-11-01T00:00:00.000Z',
          lastSeen: '2026-11-15T00:00:00.000Z',
        },
      ],
    })!;

    expect(decoded.index.byBareHost('scam-shop.pages.dev')).toHaveLength(1);
    expect(decoded.index.byBareHost('other-shop.pages.dev')).toEqual([]);
    expect(decoded.index.byBareHost('pages.dev')).toEqual([]);
    expect(decoded.index.byBareHost('drive.google.com')).toEqual([]);
  });

  it('空清單也能正常編碼與解碼', () => {
    const decoded = roundTrip({ sourceUpdatedAt: updatedAt, entries: [] });
    expect(decoded).not.toBeNull();
    expect(decoded!.sourceUpdatedAt).toEqual(updatedAt);
    expect(decoded!.index.byUrl('evil.example')).toEqual([]);
    expect(decoded!.index.byDomain('evil.example')).toEqual([]);
    expect(decoded!.index.byBareHost('a.pages.dev')).toEqual([]);
  });

  it('最後發現早於首次發現（外部來源時鐘異常）也能無損還原', () => {
    const decoded = roundTrip({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'https://skew.example/a',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-20T10:00:00.000Z',
          lastSeen: '2026-11-18T08:00:00.000Z',
        },
      ],
    })!;

    expect(decoded.index.byUrl('skew.example/a')).toEqual([
      {
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-20T10:00:00.000Z',
        lastSeen: '2026-11-18T08:00:00.000Z',
      },
    ]);
  });

  it('SHA-256 前 64 bits 符合 NIST 標準測試向量', () => {
    // 來源：NIST FIPS 180-4 / CSRC SHA-256 test vectors
    // "" -> e3b0c442 98fc1c14 ...
    expect(sha256Hash64('')).toEqual([0xe3b0c442, 0x98fc1c14]);
    // "abc" -> ba7816bf 8f01cfea ...
    expect(sha256Hash64('abc')).toEqual([0xba7816bf, 0x8f01cfea]);
    // 超過單一 64-byte block 的輸入（56 bytes）-> 248d6a61 d20638b8 ...
    expect(sha256Hash64('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toEqual([0x248d6a61, 0xd20638b8]);
  });

  it('損毀、版本不符或被截斷的二進位資料一律回傳 null', () => {
    const valid = encodeMaliciousIndex({
      sourceUpdatedAt: updatedAt,
      entries: [
        {
          url: 'https://evil.example/login',
          source: 'URLhaus',
          threat: 'malware',
          firstSeen: '2026-11-18T08:00:00.000Z',
          lastSeen: '2026-11-19T10:23:00.000Z',
        },
      ],
    });

    const wrongMagic = valid.slice();
    wrongMagic[3] = 0x32; // WTH2

    const trailingGarbage = new Uint8Array(valid.length + 1);
    trailingGarbage.set(valid);

    const invalidMeta = valid.slice();
    invalidMeta[invalidMeta.length - 1] = 0xff;

    expect(decodeMaliciousIndex(new Uint8Array())).toBeNull();
    expect(decodeMaliciousIndex(wrongMagic)).toBeNull();
    expect(decodeMaliciousIndex(valid.subarray(0, 12))).toBeNull();
    expect(decodeMaliciousIndex(valid.subarray(0, valid.length - 1))).toBeNull();
    expect(decodeMaliciousIndex(trailingGarbage)).toBeNull();
    expect(decodeMaliciousIndex(invalidMeta)).toBeNull();
  });
});
