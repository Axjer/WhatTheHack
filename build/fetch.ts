/**
 * 每日更新腳本共用的抓取工具：抓文字、讀上一份資料檔。
 * 失敗一律回傳 null，不丟出例外，讓更新腳本沿用上一份、網站照常部署。
 */
import { readFile } from 'node:fs/promises';

const USER_AGENT = 'hack-ni-hao-data-builder';
const TIMEOUT_MS = 60_000;

/** 額外的請求設定（例如 ThreatFox API 要用 POST、把金鑰放在 header） */
type RequestOptions = {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  /** 一次抓取（含下載內容）最多等多久，預設 60 秒 */
  timeoutMs?: number;
  /** 最多試幾次，預設 1 次；連線失敗、逾時或 5xx 才重試 */
  attempts?: number;
};

/** 抓取文字；失敗時回傳 null。log 只印標籤與狀態，不印網址與 header（可能含金鑰） */
export async function fetchText(label: string, url: string, options: RequestOptions = {}): Promise<string | null> {
  const { method, headers, body, timeoutMs = TIMEOUT_MS, attempts = 1 } = options;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const startedAt = Date.now();
    let receivedBytes = 0;
    try {
      const response = await fetch(url, {
        method,
        body,
        headers: { 'User-Agent': USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        console.warn(`${label}：抓取失敗（HTTP ${response.status}）`);
        if (response.status < 500) return null;
        continue;
      }
      // 自己讀內容而不用 response.text()：逾時的時候才知道是完全沒回應，還是下載太慢
      const decoder = new TextDecoder();
      let text = '';
      for await (const chunk of response.body ?? []) {
        receivedBytes += chunk.byteLength;
        text += decoder.decode(chunk, { stream: true });
      }
      return text + decoder.decode();
    } catch (error) {
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      const megabytes = (receivedBytes / 1_000_000).toFixed(1);
      console.warn(
        `${label}：抓取失敗（${error instanceof Error ? error.name : 'unknown error'}，${seconds} 秒、已下載 ${megabytes} MB）`,
      );
    }
  }
  return null;
}

/**
 * 讀上一份資料檔：有 previousUrl（目前已部署的網址）就從網站抓，否則讀本機的輸出檔。
 * 格式不符 isValid 或讀取失敗時回傳 null。
 */
export async function readPrevious<T>(
  label: string,
  previousUrl: string | undefined,
  localFile: URL,
  isValid: (value: unknown) => value is T,
): Promise<T | null> {
  try {
    const text = previousUrl ? await fetchText(label, previousUrl) : await readFile(localFile, 'utf8');
    const value: unknown = text ? JSON.parse(text) : null;
    return isValid(value) ? value : null;
  } catch {
    return null;
  }
}
