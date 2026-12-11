import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom 沒有實作 scrollTo（換頁會捲回頂端）；node 環境的測試沒有 window
if (typeof window !== 'undefined') window.scrollTo = vi.fn();

afterEach(cleanup);
