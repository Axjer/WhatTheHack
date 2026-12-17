import type { IndexedMaliciousList } from '../analysis/analyzeUrl';
import { decodeMaliciousIndex } from './maliciousIndexFile';

const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;

/**
 * 載入每日更新的惡意網址二進位雜湊索引檔（public/data/malicious-index.bin）。
 * 只下載資料檔；使用者輸入的網址不會送出，比對全部在瀏覽器內完成。
 *
 * 檔案在建置時預先以 gzip 壓縮，確保無論 GitHub Pages 是否對 .bin 啟用傳輸壓縮都能維持小體積；
 * 這裡以檔頭魔數自動辨識：若伺服器或代理層已經解壓（直接是 WTH1），就不重複解壓。
 */
export async function loadMaliciousList(): Promise<IndexedMaliciousList> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/malicious-index.bin`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  let bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length >= 2 && bytes[0] === GZIP_MAGIC_0 && bytes[1] === GZIP_MAGIC_1) {
    bytes = await gunzip(bytes);
  }
  const list = decodeMaliciousIndex(bytes);
  if (!list) throw new Error('惡意網址清單格式不符');
  return list;
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
