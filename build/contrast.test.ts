// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { blend, contrastRatio, parseColorTokens } from './contrast';

const white = { l: 1, c: 0, h: 0 };

describe('contrastRatio', () => {
  it('黑與白的對比為 21:1', () => {
    expect(contrastRatio({ l: 0, c: 0, h: 0 }, white)).toBeCloseTo(21, 2);
  });

  it('純紅 #FF0000 對白色約為 4:1，且與參數順序無關', () => {
    const red = { l: 0.62796, c: 0.25768, h: 29.2339 };
    expect(contrastRatio(red, white)).toBeCloseTo(4, 1);
    expect(contrastRatio(white, red)).toBeCloseTo(4, 1);
  });
});

describe('blend', () => {
  it('半透明的黑疊在白底上，對比度等同疊出來的灰（50% 約為 #808080，對白色約 3.95:1）', () => {
    const black = { l: 0, c: 0, h: 0 };
    expect(contrastRatio(blend(black, 0.5, white), white)).toBeCloseTo(3.95, 1);
  });

  it('不透明度 1 是上層顏色，0 是底色', () => {
    const black = { l: 0, c: 0, h: 0 };
    expect(contrastRatio(blend(black, 1, white), white)).toBeCloseTo(21, 2);
    expect(contrastRatio(blend(black, 0, white), white)).toBeCloseTo(1, 2);
  });
});

describe('parseColorTokens', () => {
  it('讀出 --color-* 的 OKLCH 值，百分比亮度換成 0–1', () => {
    const css = `
      @theme {
        --color-surface: oklch(98.5% 0.005 250);
        --color-primary: oklch(42% 0.12 260);
        --font-sans: 'Noto Sans TC', sans-serif;
      }
    `;
    expect(parseColorTokens(css)).toEqual({
      surface: { l: 0.985, c: 0.005, h: 250 },
      primary: { l: 0.42, c: 0.12, h: 260 },
    });
  });
});
