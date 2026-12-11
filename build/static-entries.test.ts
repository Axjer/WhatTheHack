// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { notFoundPage, pages } from '../src/routes';
import { staticEntries } from './static-entries';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const entries = staticEntries(template, pages, notFoundPage);

/** 搜尋引擎在某個檔案裡看到的標題與描述 */
function metaOf(file: string) {
  const html = entries.find((entry) => entry.file === file)?.html ?? '';
  return {
    titles: [...html.matchAll(/<title>(.*?)<\/title>/g)].map(([, title]) => title),
    descriptions: [...html.matchAll(/<meta name="description" content="(.*?)" \/>/g)].map(([, content]) => content),
  };
}

const pageFiles = ['index.html', 'analyze/index.html', 'intel/index.html', 'about/index.html'];

describe('staticEntries', () => {
  it('四個頁面各有一個 HTML 檔，另加 404.html 處理未知路徑', () => {
    expect(entries.map(({ file }) => file)).toEqual([...pageFiles, '404.html']);
  });

  it.each([
    ['index.html', '駭你好｜網址安全查詢，用白話看懂資安'],
    ['analyze/index.html', '網址分析：這個網址可以點嗎？可疑連結測試｜駭你好'],
    ['intel/index.html', '最新情資：白話資安新聞與正被攻擊的軟體｜駭你好'],
    ['about/index.html', '來源與說明：防詐騙網址檢查怎麼判定｜駭你好'],
    ['404.html', '找不到這個頁面｜駭你好'],
  ])('%s 的標題是「%s」，標題與描述都只有一個', (file, title) => {
    const { titles, descriptions } = metaOf(file);
    expect(titles).toEqual([title]);
    expect(descriptions).toHaveLength(1);
  });

  it('每個頁面的描述都不同，長度在搜尋結果大致顯示得完的範圍', () => {
    const descriptions = pageFiles.map((file) => metaOf(file).descriptions[0]);
    expect(new Set(descriptions).size).toBe(pageFiles.length);
    for (const description of descriptions) {
      expect(description.length).toBeGreaterThanOrEqual(40);
      expect(description.length).toBeLessThanOrEqual(90);
    }
  });

  const keywords = ['網址安全查詢', '這個網址可以點嗎', '防詐騙網址檢查', '可疑連結測試'];

  it.each(pageFiles)('%s 的標題或描述含有長尾關鍵字', (file) => {
    const { titles, descriptions } = metaOf(file);
    const text = [...titles, ...descriptions].join('');
    expect(keywords.some((keyword) => text.includes(keyword))).toBe(true);
  });

  it.each(keywords)('至少一個頁面的標題或描述用到「%s」', (keyword) => {
    const text = pageFiles.flatMap((file) => Object.values(metaOf(file)).flat()).join('');
    expect(text).toContain(keyword);
  });

  it('標題與描述裡的 HTML 特殊字元會跳脫，不會弄壞標籤', () => {
    const page = { path: '/x', title: '<b> & $&', description: '"引號" & $1' };
    const [{ html }] = staticEntries(template, [page], notFoundPage);
    expect(html).toContain('<title>&lt;b&gt; &amp; $&amp;</title>');
    expect(html).toContain('<meta name="description" content="&quot;引號&quot; &amp; $1" />');
  });

  it('範本裡找不到標題或描述 → 丟出錯誤，不會默默產生沒有描述的頁面', () => {
    expect(() => staticEntries('<html></html>', pages, notFoundPage)).toThrow('index.html');
  });
});
