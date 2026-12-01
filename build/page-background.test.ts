// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

/** 取出某個 selector 的第一條規則內容 */
function ruleBody(selector: string): string {
  const match = css.match(new RegExp(String.raw`(?:^|[\s}])${selector}\s*\{([^{}]*)\}`));
  return match?.[1] ?? '';
}

describe('頁面底色', () => {
  it('頁面以外的區域（手機瀏覽器工具列後方、拉過頭時露出的部分）用導覽列與頁尾的海軍藍，不露出白色', () => {
    expect(ruleBody('html')).toMatch(/background-color:\s*var\(--color-navy\)/);
  });

  it('頁面內容本身仍是冷白底', () => {
    expect(ruleBody('body')).toMatch(/background-color:\s*var\(--color-surface\)/);
  });
});
