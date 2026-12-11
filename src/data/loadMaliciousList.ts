import type { MaliciousList } from '../analysis/analyzeUrl';
import { loadJson } from './loadJson';
import { decodeMaliciousList } from './maliciousListFile';

/** 載入每日更新的惡意網址清單 */
export async function loadMaliciousList(): Promise<MaliciousList> {
  const list = decodeMaliciousList(await loadJson<unknown>('malicious-urls.json'));
  if (!list) throw new Error('惡意網址清單格式不符');
  return list;
}
