import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MaliciousList } from '../analysis/analyzeUrl';
import { loadMaliciousList } from './loadMaliciousList';
import { encodeMaliciousIndex } from './maliciousIndexFile';

const sampleList: MaliciousList = {
  sourceUpdatedAt: {
    URLhaus: '2026-12-10T22:00:00.000Z',
    OpenPhish: '2026-12-10T22:00:00.000Z',
    ThreatFox: null,
  },
  entries: [
    {
      url: 'https://evil.example/login',
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: '2026-11-18T08:00:00.000Z',
      lastSeen: '2026-11-19T10:23:00.000Z',
    },
  ],
};

function binaryResponse(bytes: Uint8Array): Response {
  const copy = new Uint8Array(bytes);
  return new Response(copy.buffer);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadMaliciousList', () => {
  it('以 no-cache 載入 malicious-index.bin（未壓縮時直接解碼）', async () => {
    const encoded = encodeMaliciousIndex(sampleList);
    const fetchMock = vi.fn(async () => binaryResponse(encoded));
    vi.stubGlobal('fetch', fetchMock);

    const loaded = await loadMaliciousList();
    expect(fetchMock).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}data/malicious-index.bin`, { cache: 'no-cache' });
    expect(loaded.sourceUpdatedAt).toEqual(sampleList.sourceUpdatedAt);
    expect(loaded.index.byUrl('evil.example/login')).toHaveLength(1);
  });

  it('收到 gzip 壓縮的 malicious-index.bin 時自動解壓再解碼', async () => {
    const gzipped = gzipSync(encodeMaliciousIndex(sampleList));
    vi.stubGlobal('fetch', vi.fn(async () => binaryResponse(gzipped)));

    const loaded = await loadMaliciousList();
    expect(loaded.sourceUpdatedAt).toEqual(sampleList.sourceUpdatedAt);
    expect(loaded.index.byUrl('evil.example/login')).toHaveLength(1);
  });

  it('伺服器回錯誤 → 丟出 HTTP 錯誤', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(loadMaliciousList()).rejects.toThrow('HTTP 404');
  });

  it('檔案內容毀損 → 丟出格式錯誤', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => binaryResponse(new Uint8Array([1, 2, 3, 4]))));
    await expect(loadMaliciousList()).rejects.toThrow('惡意網址清單格式不符');
  });
});
