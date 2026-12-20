import type { CSSProperties } from 'react';

/** 使用者是否要求減少動態效果 */
export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** 動畫延遲（CSS 變數 --delay），讓同一組插畫／動畫裡的元素依序出現 */
export function animationDelay(seconds: number): CSSProperties {
  return { '--delay': `${seconds}s` } as CSSProperties;
}
