// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchText } from './fetch.ts';

const URL_WITH_KEY = 'https://feed.example/SECRET-KEY/list.csv';
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubFetch(...responses: (() => Promise<Response>)[]) {
  const fetchMock = vi.fn((..._args: unknown[]) => responses[Math.min(fetchMock.mock.calls.length, responses.length) - 1]());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const ok = async () => new Response('內容');
const status = (code: number) => async () => new Response('', { status: code });
const broken = async () => {
  throw new TypeError(`fetch failed: ${URL_WITH_KEY}`);
};

describe('fetchText', () => {
  it('回傳文字', async () => {
    stubFetch(ok);
    await expect(fetchText('來源', URL_WITH_KEY)).resolves.toBe('內容');
  });

  it('預設只試一次', async () => {
    const fetchMock = stubFetch(broken, ok);
    await expect(fetchText('來源', URL_WITH_KEY)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['連線失敗', broken],
    ['伺服器錯誤', status(503)],
  ])('%s：重試後成功', async (_, failure) => {
    const fetchMock = stubFetch(failure, ok);
    await expect(fetchText('來源', URL_WITH_KEY, { attempts: 2 })).resolves.toBe('內容');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('4xx（例如金鑰錯誤）重試也沒用：不重試', async () => {
    const fetchMock = stubFetch(status(403), ok);
    await expect(fetchText('來源', URL_WITH_KEY, { attempts: 2 })).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('內容下載到一半逾時：回傳 null，log 寫出已下載多少，不印網址', async () => {
    vi.stubGlobal('fetch', async (_url: string, { signal }: RequestInit) => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(2_000_000));
          signal!.addEventListener('abort', () => controller.error(signal!.reason));
        },
      });
      return new Response(body);
    });
    await expect(fetchText('來源', URL_WITH_KEY, { timeoutMs: 50 })).resolves.toBeNull();
    const log = warn.mock.calls.flat().join('\n');
    expect(log).toMatch(/TimeoutError.*已下載 2\.0 MB/);
    expect(log).not.toContain('SECRET-KEY');
  });
});
