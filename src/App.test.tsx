import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const pageHeadings = [
  { label: '網址分析', heading: '網址分析' },
  { label: '最新情資', heading: '最新情資' },
  { label: '來源與說明', heading: '來源與說明' },
];

describe('導覽列', () => {
  it('依序列出三個內頁（首頁由 logo 進入）', () => {
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: '主要導覽' });
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(labels).toEqual(['網址分析', '最新情資', '來源與說明']);
  });

  it('點擊 logo 回到首頁', async () => {
    const user = userEvent.setup();
    renderAt('/intel');

    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: '駭你好' }));

    expect(screen.getByRole('heading', { level: 1, name: '駭你好' })).toBeInTheDocument();
  });

  it('點擊連結會切換到對應頁面', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: '主要導覽' });

    for (const { label, heading } of pageHeadings) {
      await user.click(within(nav).getByRole('link', { name: label }));
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    }
  });

  it('只把目前所在頁面標示為 aria-current', () => {
    renderAt('/intel');
    const nav = screen.getByRole('navigation', { name: '主要導覽' });
    const current = within(nav)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent);
    expect(current).toEqual(['最新情資']);
  });
});

describe('換頁時的捲動位置', () => {
  it('點連結換頁 → 捲回頂端', async () => {
    const user = userEvent.setup();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockClear();
    renderAt('/intel');
    expect(scrollTo).not.toHaveBeenCalled();

    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: '駭你好' }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('連結帶段落錨點 → 不捲回頂端', async () => {
    const user = userEvent.setup();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockClear();
    Element.prototype.scrollIntoView = vi.fn();
    renderAt('/intel');

    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: '免責聲明' }));
    expect(scrollTo).not.toHaveBeenCalled();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });
});

describe('頁尾', () => {
  it.each(['/', '/intel', '/no-such-page'])('%s 最下方有頁尾，含 logo 連結、GitHub 連結與免責聲明', (path) => {
    renderAt(path);
    const footer = screen.getByRole('contentinfo');

    expect(within(footer).getByRole('link', { name: '駭你好' })).toHaveAttribute('href', '/');
    expect(within(footer).getByRole('link', { name: 'GitHub 專案原始碼' })).toHaveAttribute(
      'href',
      'https://github.com/Axjer/WhatTheHack',
    );
    expect(footer).toHaveTextContent('判定結果僅供參考，詳見免責聲明');
    expect(within(footer).getByRole('link', { name: '免責聲明' })).toHaveAttribute('href', '/about#disclaimer');
    expect(within(footer).queryByText(/「查無紀錄」不代表網址安全/)).not.toBeInTheDocument();
  });

  it('點擊頁尾的「免責聲明」前往來源與說明頁的免責聲明段落', async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderAt('/intel');

    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: '免責聲明' }));

    expect(screen.getByRole('heading', { level: 1, name: '來源與說明' })).toBeInTheDocument();
    expect(scrollIntoView.mock.contexts).toEqual([screen.getByRole('region', { name: '免責聲明' })]);
    // jsdom 沒有 scrollIntoView：用完拿掉，不留給後面的測試
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('點擊頁尾的 logo 回到首頁', async () => {
    const user = userEvent.setup();
    renderAt('/intel');

    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: '駭你好' }));

    expect(screen.getByRole('heading', { level: 1, name: '駭你好' })).toBeInTheDocument();
  });
});

describe('未知路徑', () => {
  it('顯示找不到頁面，並可回到首頁', async () => {
    const user = userEvent.setup();
    renderAt('/no-such-page');
    expect(screen.getByRole('heading', { level: 1, name: '找不到這個頁面' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: '回到首頁' }));

    expect(screen.getByRole('heading', { level: 1, name: '駭你好' })).toBeInTheDocument();
  });
});

describe('漢堡選單', () => {
  it('預設收合，點擊後展開三個內頁連結', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const toggle = screen.getByRole('button', { name: '開啟選單' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: '手機選單' })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAccessibleName('關閉選單');
    const menu = screen.getByRole('navigation', { name: '手機選單' });
    expect(within(menu).getAllByRole('link')).toHaveLength(3);
  });

  it('從選單切換頁面後自動收合', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: '開啟選單' }));
    const menu = screen.getByRole('navigation', { name: '手機選單' });

    await user.click(within(menu).getByRole('link', { name: '最新情資' }));

    expect(screen.getByRole('heading', { level: 1, name: '最新情資' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '手機選單' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '開啟選單' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('按 Esc 收合選單，焦點回到選單按鈕', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: '開啟選單' }));
    await user.tab();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('navigation', { name: '手機選單' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '開啟選單' })).toHaveFocus();
  });
});
