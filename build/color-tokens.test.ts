// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blend, contrastRatio, parseColorTokens, type Color } from './contrast';

const tokens = parseColorTokens(readFileSync(new URL('../src/index.css', import.meta.url), 'utf8'));

/** 顏色的寫法同 Tailwind：token 名稱，半透明時加「/不透明度」，並用 under 指定疊在哪個底色上 */
function color(name: string, under?: Color): Color {
  const [token, opacity] = name.split('/');
  expect(tokens[token], `缺少 --color-${token}`).toBeDefined();
  if (!opacity) return tokens[token];
  if (!under) throw new Error(`${name} 是半透明的，要指定疊在哪個底色上`);
  return blend(tokens[token], Number(opacity) / 100, under);
}

/** 底色：token 名稱，或「primary/10 on surface-raised」這種半透明底色疊在另一個底色上 */
function backgroundColor(background: string): Color {
  const [top, base] = background.split(' on ');
  return base ? color(top, color(base)) : color(top);
}

function ratio(foreground: string, background: string): number {
  const under = backgroundColor(background);
  return contrastRatio(color(foreground, under), under);
}

/** 實際會出現的「文字 on 底色」組合（CLAUDE.md 色彩 token 用途） */
const textOnBackground = [
  ['text-primary', 'surface'],
  ['text-primary', 'surface-raised'],
  ['text-secondary', 'surface'],
  ['text-secondary', 'surface-raised'],
  ['text-primary', 'surface-hero'],
  ['text-secondary', 'surface-hero'],
  ['primary', 'surface'],
  ['primary', 'surface-raised'],
  // 文字連結的 hover 色
  ['primary-hover', 'surface'],
  ['primary-hover', 'surface-raised'],
  // 標籤（AI 摘要、已被用於勒索軟體攻擊）的淺底
  ['primary', 'primary/10 on surface-raised'],
  ['primary', 'primary/10 on surface'],
  // 深藍底上較淡的白字：頁尾說明、痛點的解法句；/70 是頁尾連結的 hover
  ['surface-raised/80', 'navy'],
  ['surface-raised/70', 'navy'],
  ['surface-raised', 'primary'],
  ['surface-raised', 'primary-hover'],
  ['surface-raised', 'navy'],
  ['surface-raised', 'navy-hover'],
  ['surface-raised', 'navy-raised'],
  ['text-primary', 'surface-sunken'],
  ['text-secondary', 'surface-sunken'],
  ['primary', 'surface-sunken'],
  ['text-primary', 'surface-muted'],
  ['text-secondary', 'surface-muted'],
  ['danger', 'danger-bg'],
  ['text-primary', 'warning-bg'],
  ['text-primary', 'warning'],
  ['unknown', 'unknown-bg'],
] as const;

/** focus 外框、輸入框邊框與輪播箭頭：3:1 即可。輪播指示線沒輪到的那條依規格是淡色，不在此列 */
const uiOnBackground = [
  // focus 外框
  ['primary', 'surface'],
  ['primary', 'surface-hero'],
  ['primary', 'surface-muted'],
  ['primary', 'surface-raised'],
  ['surface-raised', 'navy'],
  // 網址輸入框的邊框：外側是卡片，內側是輸入框底色
  ['text-primary/50', 'surface-raised'],
  ['text-primary/50', 'surface'],
  // 輪播左右箭頭（hover 時底色變淺灰）
  ['navy', 'surface-raised'],
  ['navy', 'surface-muted'],
] as const;

describe('色彩 token 對比度', () => {
  it.each(textOnBackground)('%s 文字在 %s 底上達 WCAG AA（4.5:1）', (text, background) => {
    expect(ratio(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(uiOnBackground)('%s 的外框或圖示在 %s 底上達 WCAG AA（3:1）', (foreground, background) => {
    expect(ratio(foreground, background)).toBeGreaterThanOrEqual(3);
  });
});
