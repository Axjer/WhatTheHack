import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AboutPage from './AboutPage';

function renderPage(path = '/about') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AboutPage />
    </MemoryRouter>,
  );
}

const section = (name: string) => screen.getByRole('region', { name });

describe('來源與說明頁', () => {
  it('列出五個資料來源，各自在新分頁開啟', () => {
    renderPage();
    const sources = section('資料來源');
    for (const name of [
      /^URLhaus/,
      /^OpenPhish（在新分頁開啟）/,
      /^ThreatFox/,
      /^The Hacker News/,
      /^CISA KEV/,
    ]) {
      const link = within(sources).getByRole('link', { name });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    }
    expect(sources).not.toHaveTextContent('用在：');
  });

  it('依序說明判定順序，每一步符合就停在對應的判定結果', () => {
    renderPage();
    const ladder = within(section('網址分析怎麼判定')).getByRole('list', { name: '判定順序' });
    const steps = [...ladder.querySelectorAll<HTMLElement>(':scope > li')];

    expect(steps.map((step) => within(step).getByRole('heading', { level: 3 }).textContent)).toEqual([
      '第 1 步：網址在惡意網址清單中嗎？',
      '第 2 步：網址有任何一項警訊嗎？',
      '第 3 步：以上都沒有',
    ]);
    expect(steps[0]).toHaveTextContent('已知惡意');
    expect(steps[1]).toHaveTextContent('可疑');
    expect(steps[2]).toHaveTextContent('查無紀錄');
  });

  it('燈號只有文字標籤，不放 emoji', () => {
    renderPage();
    const region = section('網址分析怎麼判定');
    const lights = [...region.querySelectorAll<HTMLElement>('p.text-h2')];
    expect(lights.map((light) => light.textContent!.replace(/^(符合就)?判定為/, ''))).toEqual([
      '已知惡意',
      '可疑',
      '查無紀錄',
    ]);
  });

  it('說明三項警訊，範例網址以 defang 格式顯示且不可點擊', () => {
    renderPage();
    const region = section('網址分析怎麼判定');
    for (const sign of ['直接使用 IP 位址', '短網址服務', '網址中含「@」']) {
      expect(within(region).getByText(sign)).toBeInTheDocument();
    }
    expect(within(region).getByText('hxxps://bank[.]com@evil[.]com')).toBeInTheDocument();
    expect(within(region).queryByRole('link', { name: /evil/ })).not.toBeInTheDocument();
  });

  it('查無紀錄那一步直接說明為什麼不代表安全', () => {
    renderPage();
    const ladder = within(section('網址分析怎麼判定')).getByRole('list', { name: '判定順序' });
    const lastStep = [...ladder.querySelectorAll<HTMLElement>(':scope > li')].at(-1)!;
    expect(lastStep).toHaveTextContent('這不代表網址安全');
    expect(lastStep).toHaveTextContent('還沒被收錄');
  });

  it('不另設「為什麼沒有綠燈」一段', () => {
    renderPage();
    expect(screen.queryByRole('region', { name: '為什麼沒有綠燈' })).not.toBeInTheDocument();
  });

  it('最新情資怎麼整理：分成新聞摘要與最近正被攻擊的軟體', () => {
    renderPage();
    const titles = within(section('最新情資怎麼整理'))
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual(['新聞摘要', '最近正被攻擊的軟體']);
  });

  it('依序說明新聞摘要怎麼產生，並提醒 AI 摘要可能出錯、以原文為準', () => {
    renderPage();
    const region = section('最新情資怎麼整理');
    const steps = within(within(region).getByRole('list', { name: '新聞摘要的產生步驟' }))
      .getAllByRole('listitem')
      .map((step) => step.textContent);

    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatch(/The Hacker News 過去 24 小時/);
    expect(steps[1]).toMatch(/3 篇/);
    expect(steps[2]).toMatch(/只根據原文/);
    expect(region).toHaveTextContent('AI 摘要可能出錯');
    expect(region).toHaveTextContent('以原文為準');
  });

  it('說明最近正被攻擊的軟體代表什麼、勒索軟體標籤，以及該怎麼做', () => {
    renderPage();
    const region = section('最新情資怎麼整理');

    expect(region).toHaveTextContent('CISA 已確認有攻擊者正在利用');
    expect(region).not.toHaveTextContent('不只是理論上');
    expect(within(region).getByText('已被用於勒索軟體攻擊')).toBeInTheDocument();
    expect(region).toHaveTextContent('請盡快更新到最新版');
  });

  it('最新情資的說明不使用燈號顏色', () => {
    renderPage();
    const classes = [...section('最新情資怎麼整理').querySelectorAll('*')].flatMap((element) => [...element.classList]);
    expect(classes.filter((name) => /-(danger|warning|unknown)(-bg)?(\/\d+)?$/.test(name))).toEqual([]);
  });

  it('隱私聲明：輸入不離開瀏覽器', () => {
    renderPage();
    expect(section('隱私')).toHaveTextContent('你輸入的網址不會離開你的瀏覽器。');
  });

  it('免責聲明：判定結果僅供參考', () => {
    renderPage();
    const region = section('免責聲明');
    expect(region).toHaveTextContent('判定結果僅供參考');
    expect(region).toHaveTextContent('「查無紀錄」不代表網址安全');
  });

  it('不使用 GLOSSARY.md 列為避免的用詞', () => {
    const { container } = renderPage();
    expect(container).not.toHaveTextContent(/白名單|黑名單|特徵碼|風險等級|風險因子|掃描結果/);
  });

  it('目錄連到本頁每一段', () => {
    renderPage();
    const toc = screen.getByRole('navigation', { name: '本頁目錄', hidden: true });
    for (const link of within(toc).getAllByRole('link', { hidden: true })) {
      const id = link.getAttribute('href')!.slice(1);
      expect(document.getElementById(id)?.tagName).toBe('SECTION');
    }
  });
});

describe('目錄標出目前在看的段落', () => {
  const toc = () => screen.getByRole('navigation', { name: '本頁目錄', hidden: true });
  const current = () =>
    within(toc())
      .getAllByRole('link', { hidden: true })
      .filter((link) => link.getAttribute('aria-current') === 'location')
      .map((link) => link.textContent);

  /** 模擬各段落的頂端位置（相對視窗頂端，px） */
  function placeSections(tops: Record<string, number>) {
    for (const [id, top] of Object.entries(tops)) {
      vi.spyOn(document.getElementById(id)!, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
    }
  }

  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('一開始標出第一段', () => {
    renderPage();
    expect(current()).toEqual(['網址分析怎麼判定']);
  });

  it('從別頁帶著段落錨點進來時，標出那一段', () => {
    // jsdom 沒有 scrollIntoView：裝上模擬版，afterEach 拿掉
    Element.prototype.scrollIntoView = vi.fn();
    renderPage('/about#intel');
    expect(current()).toEqual(['最新情資怎麼整理']);
  });

  it('快捲到底時，最後幾段較短的段落也會依序標出（不會跳過「隱私」）', () => {
    renderPage();
    // 視窗高 768px（jsdom 預設），頁面總高 3000px：最多捲到 2232px
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(3000);
    const scrollTo = (y: number) => {
      vi.spyOn(window, 'scrollY', 'get').mockReturnValue(y);
      fireEvent.scroll(window);
    };

    // 離底部還有半個視窗：「隱私」頂端在畫面中間偏上，「免責聲明」還在下方
    placeSections({ verdict: -2000, intel: -1400, sources: -700, privacy: 300, disclaimer: 700 });
    scrollTo(1848);
    expect(current()).toEqual(['隱私']);

    // 捲到底：「免責聲明」整段都在畫面裡
    placeSections({ verdict: -2400, intel: -1800, sources: -1100, privacy: -100, disclaimer: 300 });
    scrollTo(2232);
    expect(current()).toEqual(['免責聲明']);
  });

  it('點了某一項之後拖曳捲軸（按下滑鼠）也算自己捲動', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(toc()).getByRole('link', { name: '隱私', hidden: true }));
    placeSections({ verdict: -900, intel: 100, sources: 800, privacy: 1500, disclaimer: 2000 });

    fireEvent.pointerDown(window);
    fireEvent.scroll(window);

    expect(current()).toEqual(['最新情資怎麼整理']);
  });

  it('點目錄的某一項，那一項立刻標為目前位置', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(within(toc()).getByRole('link', { name: '隱私', hidden: true }));

    expect(current()).toEqual(['隱私']);
  });

  it('捲動時，標出頂端已捲過視窗上方三成的最後一段', () => {
    renderPage();
    placeSections({ verdict: -1200, intel: -300, sources: 150, privacy: 900, disclaimer: 1400 });

    fireEvent.scroll(window);

    expect(current()).toEqual(['資料來源']);
  });

  it('點了某一項之後，要等使用者自己捲動才換回依位置標示', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(toc()).getByRole('link', { name: '隱私', hidden: true }));
    placeSections({ verdict: -2000, intel: -1500, sources: -800, privacy: 0, disclaimer: 120 });

    // 點擊後頁面捲過去產生的捲動事件：仍標「隱私」
    fireEvent.scroll(window);
    expect(current()).toEqual(['隱私']);

    // 使用者自己用滾輪捲動：改依位置標示
    fireEvent.wheel(window);
    fireEvent.scroll(window);
    expect(current()).toEqual(['免責聲明']);
  });
});

describe('從別頁帶著段落錨點進來', () => {
  // jsdom 沒有 scrollIntoView：每個測試自己裝上模擬版，結束後拿掉
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('網址帶有段落錨點時，捲到那一段', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderPage('/about#intel');

    expect(scrollIntoView.mock.contexts).toEqual([section('最新情資怎麼整理')]);
  });

  it('沒有錨點時不捲動', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderPage();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
