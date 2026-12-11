import type { PageMeta } from '../src/routes.ts';

const htmlEscapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => htmlEscapes[char]);
}

/** 換掉 pattern 符合的那一段；找不到就丟出錯誤（範本改過格式），讓建置失敗而不是默默少了標題或描述 */
function replaceOnce(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) throw new Error(`index.html 裡找不到 ${pattern}`);
  // 用函式：文案裡的 $& 等字元不會被當成取代樣式
  return html.replace(pattern, () => replacement);
}

function withMeta(template: string, { title, description }: PageMeta): string {
  const withTitle = replaceOnce(template, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);
  return replaceOnce(
    withTitle,
    /<meta name="description" content="[^"]*" \/>/,
    `<meta name="description" content="${escapeHtml(description)}" />`,
  );
}

/**
 * GitHub Pages 只提供靜態檔案：每個頁面需要自己的 index.html（直接開啟時回傳 200），
 * 另外用 404.html 讓未知路徑也由 React 處理。內容都是建置出來的 index.html，只換上該頁的標題與描述，
 * 不執行 JavaScript 的搜尋引擎與連結預覽也看得到（範本裡原本的標題與描述只在開發時出現）。file 是相對於輸出資料夾的路徑。
 */
export function staticEntries(
  template: string,
  pages: readonly (PageMeta & { path: string })[],
  notFoundPage: PageMeta,
): { file: string; html: string }[] {
  return [
    ...pages.map((page) => ({
      file: page.path === '/' ? 'index.html' : `${page.path.slice(1)}/index.html`,
      html: withMeta(template, page),
    })),
    { file: '404.html', html: withMeta(template, notFoundPage) },
  ];
}
