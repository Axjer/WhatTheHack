import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaliciousList } from '../analysis/analyzeUrl';
import { decodeMaliciousIndex, encodeMaliciousIndex } from '../data/maliciousIndexFile';
import AnalyzePage from './AnalyzePage';

const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

/** 假的惡意網址清單（取代每日更新的清單檔） */
let fakeList: MaliciousList;

/** 假清單；URLhaus 與 OpenPhish 各自的更新時間（null 表示從未成功更新），其他來源與 OpenPhish 相同 */
function listUpdatedAt(urlhaus: string | null, openphish: string | null = urlhaus): MaliciousList {
  return {
    sourceUpdatedAt: { URLhaus: urlhaus, OpenPhish: openphish, ThreatFox: openphish },
    entries: [
      {
        url: 'https://evil-login.example/pay',
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-13T00:00:00.000Z',
        lastSeen: '2026-11-18T00:00:00.000Z',
      },
      {
        url: 'https://evil-login.example/pay',
        source: 'OpenPhish',
        threat: 'phishing',
        firstSeen: '2026-11-14T00:00:00.000Z',
        lastSeen: '2026-11-15T00:00:00.000Z',
      },
      {
        url: 'https://drive.google.com/file/d/fake-malware-file/view',
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-12T00:00:00.000Z',
        lastSeen: '2026-11-16T00:00:00.000Z',
      },
    ],
  };
}

/** 設為 true 時，清單載入失敗 */
let loadFails: boolean;

vi.mock('../data/loadMaliciousList', () => ({
  loadMaliciousList: () =>
    loadFails ? Promise.reject(new Error('HTTP 404')) : Promise.resolve(decodeMaliciousIndex(encodeMaliciousIndex(fakeList))!),
}));

beforeEach(() => {
  loadFails = false;
  // 預設是所有來源都剛更新過的清單
  fakeList = listUpdatedAt(hoursAgo(1));
});

/** 模擬使用者開啟「減少動態效果」偏好 */
function mockReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
}

/** 渲染網址分析頁，並等清單載入完成（這些測試關注判定報告，先略過 900ms 分析動畫） */
async function setup() {
  mockReducedMotion();
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <AnalyzePage />
    </MemoryRouter>,
  );
  await screen.findByText(/^清單更新於：/);
  async function analyze(text: string) {
    const input = screen.getByRole('textbox', { name: '要查詢的網址' });
    await user.clear(input);
    if (text) {
      await user.click(input);
      await user.paste(text);
    }
    await user.click(screen.getByRole('button', { name: '查詢' }));
  }
  return { user, analyze };
}

const verdictHeading = () => screen.queryByRole('heading', { level: 2, name: /^判定結果：/ });
const verdictCard = () => screen.getByRole('region', { name: /^判定結果：/ });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('惡意網址清單的更新時間', () => {
  it('以台灣時間顯示「清單更新於：YYYY-MM-DD HH:MM」，取最舊的來源', async () => {
    fakeList = listUpdatedAt('2026-11-13T00:00:00.000Z', '2026-11-19T00:00:00.000Z');
    await setup();
    expect(screen.getByText('清單更新於：2026-11-13 08:00')).toBeInTheDocument();
  });

  it('某個來源超過 48 小時沒更新 → 指出是哪個來源，提醒結果可能不夠新', async () => {
    fakeList = listUpdatedAt(hoursAgo(49), hoursAgo(1));
    await setup();
    expect(screen.getByText('URLhaus 已超過 48 小時沒有更新，判定結果可能不夠新。')).toBeInTheDocument();
  });

  it('某個來源從未成功更新 → 同樣提醒', async () => {
    fakeList = listUpdatedAt(null, hoursAgo(1));
    await setup();
    expect(screen.getByText('URLhaus 已超過 48 小時沒有更新，判定結果可能不夠新。')).toBeInTheDocument();
  });

  it('清單載入完之前 → 說明正在載入，且不能查詢；載入完後提示消失', async () => {
    render(
      <MemoryRouter>
        <AnalyzePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('正在載入惡意網址清單');
    expect(screen.getByRole('button', { name: '查詢' })).toBeDisabled();

    expect(await screen.findByText(/^清單更新於：/)).toBeInTheDocument();
    expect(screen.queryByText(/正在載入/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '查詢' })).toBeEnabled();
  });

  it('清單載入失敗 → 說明原因，且不能查詢', async () => {
    loadFails = true;
    render(
      <MemoryRouter>
        <AnalyzePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/無法載入惡意網址清單/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '查詢' })).toBeDisabled();
  });

  it('所有來源都在 48 小時內更新過 → 不顯示提醒', async () => {
    fakeList = listUpdatedAt(hoursAgo(47));
    await setup();
    expect(screen.queryByText(/已超過 48 小時沒有更新/)).not.toBeInTheDocument();
  });
});

describe('網址分析頁', () => {
  it('輸入框是頁面上第一個表單元件', async () => {
    await setup();
    expect(screen.getAllByRole('textbox')[0]).toHaveAccessibleName('要查詢的網址');
  });

  it('輸入框下方只提示支援的網址格式', async () => {
    await setup();
    expect(screen.getByRole('textbox', { name: '要查詢的網址' })).toHaveAccessibleDescription(
      '只支援網址（http:// 或 https://）',
    );
  });

  it.each(['', '您的包裹 https://evil-login.example/pay 待領取', 'hxxps://evil-login[.]example/pay', 'someone@example.com'])(
    '「%s」不是網址 → 顯示「請輸入網址」且不顯示燈號',
    async (text) => {
      const { analyze } = await setup();
      await analyze(text);

      expect(screen.getByText('請輸入網址')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: '要查詢的網址' })).toHaveAttribute('aria-invalid', 'true');
      expect(verdictHeading()).not.toBeInTheDocument();
    },
  );

  it('已知惡意：燈號（文字標籤，不放 emoji）、白話判斷、命中來源數與建議行動', async () => {
    const { analyze } = await setup();
    await analyze('https://evil-login.example/pay');

    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
    expect(verdictHeading()).toHaveFocus();
    const card = verdictCard();
    expect(within(card).getByText('這個網址曾被通報用來騙取帳號密碼、進行惡意程式攻擊，請不要點擊。')).toBeInTheDocument();
    expect(within(card).getByText('2 個來源命中')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '建議行動' })).toBeInTheDocument();
  });

  it.each([
    {
      verdict: '已知惡意',
      url: 'https://evil-login.example/pay',
      notClicked: ['不要點擊，也不要轉傳給別人', '直接刪除這則訊息，或撥打 165 反詐騙諮詢專線檢舉'],
      clicked: ['不要在開啟的頁面輸入任何資料', '如果已經輸入帳號密碼，立即更改密碼'],
    },
    {
      verdict: '可疑',
      url: 'https://bit.ly/3abcDEF',
      notClicked: ['先不要點擊', '向官方或該單位進行確認', '不確定時，可撥打 165 反詐騙諮詢專線詢問'],
      clicked: null,
    },
    {
      verdict: '查無紀錄',
      url: 'example.org',
      notClicked: ['不確定時，可撥打 165 反詐騙諮詢專線詢問'],
      clicked: null,
    },
  ])('$verdict：建議行動列出「尚未點擊」；只有已知惡意另有「已經點擊」（不編號）', async ({ url, notClicked, clicked }) => {
    const { analyze } = await setup();
    await analyze(url);
    const actions = screen.getByRole('region', { name: '建議行動' });
    const items = (name: string) => {
      const list = within(actions).getByRole('list', { name });
      expect(list.tagName).toBe('UL');
      return within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    };

    expect(items('尚未點擊')).toEqual(notClicked);
    if (clicked) {
      expect(items('已經點擊')).toEqual(clicked);
    } else {
      // 可疑、查無紀錄不一定是惡意網址：不假設使用者已經受騙
      expect(within(actions).queryByRole('list', { name: '已經點擊' })).not.toBeInTheDocument();
    }
    expect(actions).not.toHaveTextContent(/IT|資安窗口/);
  });

  it('查無紀錄：燈號（文字標籤，不放 emoji）與固定文案', async () => {
    const { analyze } = await setup();
    await analyze('example.org');

    expect(verdictHeading()!.textContent).toBe('判定結果：查無紀錄');
    expect(
      within(verdictCard()).getByText(
        '目前的資料庫中沒有這個網址的紀錄。這不代表它安全；如果訊息來源可疑，請先向寄件人確認，或撥打 165 反詐騙諮詢專線詢問。',
      ),
    ).toBeInTheDocument();
  });

  it('分析報告（詳細）預設折疊，展開後有網址拆解、標籤與時間、來源比對', async () => {
    const { user, analyze } = await setup();
    await analyze('https://evil-login.example/pay');

    const details = screen.getByText('分析報告（詳細）').closest('details')!;
    expect(details).not.toHaveAttribute('open');
    await user.click(screen.getByText('分析報告（詳細）'));
    expect(details).toHaveAttribute('open');

    const parts = within(details).getByRole('region', { name: '網址拆解' });
    expect(within(parts).getByText('evil-login[.]example')).toBeInTheDocument();
    expect(within(parts).getByText('網域已被通報')).toBeInTheDocument();

    const tags = within(details).getByRole('region', { name: '標籤與時間' });
    expect(within(tags).getByText('釣魚')).toBeInTheDocument();
    expect(within(tags).getByText('惡意程式')).toBeInTheDocument();

    const sources = within(details).getByRole('region', { name: '來源比對' });
    const rows = within(sources).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual(['命中', '命中', '未命中']);
  });

  it('沒有時間可顯示時，螢幕閱讀器讀到「無」，而不是畫面上的「—」', async () => {
    const { user, analyze } = await setup();
    await analyze('https://example.com');
    await user.click(screen.getByText('分析報告（詳細）'));

    for (const row of within(screen.getByRole('table')).getAllByRole('row').slice(1)) {
      expect(within(row).getByRole('cell', { name: '無' })).toBeInTheDocument();
    }
    for (const dash of screen.getAllByText('—')) expect(dash).toHaveAttribute('aria-hidden', 'true');
  });

  it('可疑：燈號（文字標籤，不放 emoji）並以白話說明符合的警訊', async () => {
    const { analyze } = await setup();
    await analyze('https://bit.ly/3abcDEF');

    expect(verdictHeading()!.textContent).toBe('判定結果：可疑');
    const card = verdictCard();
    expect(within(card).getByText(/不在惡意網址清單中，但有可疑的地方/)).toBeInTheDocument();
    expect(within(card).getByText('這是短網址，看不出點開後真正會連到哪裡。')).toBeInTheDocument();
  });

  it('ThreatFox 收錄的惡意網域：已知惡意，詳細報告列出 ThreatFox 命中', async () => {
    fakeList.entries.push({
      url: 'http://c2-panel.example',
      source: 'ThreatFox',
      threat: 'malware',
      firstSeen: '2026-11-01T00:00:00.000Z',
      lastSeen: hoursAgo(1),
    });
    const { user, analyze } = await setup();
    await analyze('https://c2-panel.example/gate.php');

    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
    expect(within(verdictCard()).getByText('這個網址所在的網域曾被通報用來進行惡意程式攻擊，請不要點擊。')).toBeInTheDocument();

    await user.click(screen.getByText('分析報告（詳細）'));
    const details = screen.getByText('分析報告（詳細）').closest('details')!;
    const sources = within(details).getByRole('region', { name: '來源比對' });
    const threatfoxRow = within(sources).getByRole('rowheader', { name: 'ThreatFox' }).closest('tr')!;
    expect(within(threatfoxRow).getByText('命中')).toBeInTheDocument();
  });

  it('共用平台上被收錄的整個子網域：網址拆解只標「網域已被通報」，不標「只比對完整網址」', async () => {
    fakeList.entries.push({
      url: 'http://scam-shop.pages.dev',
      source: 'ThreatFox',
      threat: 'malware',
      firstSeen: '2026-11-01T00:00:00.000Z',
      lastSeen: hoursAgo(1),
    });
    const { user, analyze } = await setup();
    await analyze('https://scam-shop.pages.dev/checkout');

    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
    await user.click(screen.getByText('分析報告（詳細）'));
    const parts = screen.getByRole('region', { name: '網址拆解' });
    expect(within(parts).getByText('網域已被通報')).toBeInTheDocument();
    expect(within(parts).queryByText(/只比對完整網址/)).not.toBeInTheDocument();
  });

  it('已知惡意且符合警訊：仍是已知惡意，詳細報告說明符合的警訊', async () => {
    const { user, analyze } = await setup();
    // 假清單中的網址加上「someone@」：仍連到同一個網址，但符合「網址中含 @」
    await analyze('https://someone@evil-login.example/pay');

    expect(verdictHeading()).toHaveTextContent('已知惡意');
    await user.click(screen.getByText('分析報告（詳細）'));
    const parts = screen.getByRole('region', { name: '網址拆解' });
    expect(within(parts).getByText(/瀏覽器會忽略 @ 前面的文字/)).toBeInTheDocument();
  });

  it('詳細報告不逐項列出五項警訊的檢查結果', async () => {
    const { user, analyze } = await setup();
    await analyze('example.org');
    await user.click(screen.getByText('分析報告（詳細）'));

    expect(screen.queryByRole('region', { name: '警訊檢查' })).not.toBeInTheDocument();
    expect(screen.queryByText('未符合')).not.toBeInTheDocument();
  });

  it('網址只以 defang 格式顯示，報告中沒有任何連結', async () => {
    const { analyze } = await setup();
    await analyze('https://evil-login.example/pay');

    expect(within(verdictCard()).getByText(/hxxps:\/\/evil-login\[\.\]example\/pay/)).toBeInTheDocument();
    const page = screen.getByRole('heading', { level: 1, name: '網址分析' }).closest('div')!;
    expect(page.textContent).not.toContain('evil-login.example');
    expect(within(page).queryAllByRole('link')).toHaveLength(0);
  });

  it('共用平台上網域被收錄但完整網址不符 → 查無紀錄', async () => {
    const { analyze } = await setup();
    await analyze('https://drive.google.com/file/d/my-report/view');
    expect(verdictHeading()).toHaveTextContent('查無紀錄');
  });

  it('分析時不送出任何網路請求', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { analyze } = await setup();
    await analyze('https://evil-login.example/pay');
    await analyze('example.org');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('查詢時的分析動畫', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderLoaded() {
    render(
      <MemoryRouter>
        <AnalyzePage />
      </MemoryRouter>,
    );
    await act(async () => {});
    return screen.getByRole('textbox', { name: '要查詢的網址' });
  }

  it('按下查詢合法網址後，先顯示原生 SVG 分析動畫，900ms 後才顯示分析報告', async () => {
    const input = await renderLoaded();
    fireEvent.change(input, { target: { value: 'https://evil-login.example/pay' } });
    fireEvent.click(screen.getByRole('button', { name: '查詢' }));

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('正在分析網址');
    expect(status.querySelector('svg')).toBeInTheDocument();
    // 動畫中也只顯示 defang 後的網址，不出現原始網址
    expect(status.textContent).toContain('hxxps://evil-login[.]example/pay');
    expect(status.textContent).not.toContain('evil-login.example');
    expect(verdictHeading()).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(899);
    });
    expect(verdictHeading()).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
    expect(verdictHeading()).toHaveFocus();
  });

  it('非網址輸入不播放分析動畫，立即顯示「請輸入網址」', async () => {
    const input = await renderLoaded();
    fireEvent.change(input, { target: { value: '這不是網址' } });
    fireEvent.click(screen.getByRole('button', { name: '查詢' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('請輸入網址')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '查詢' })).toBeEnabled();
  });

  it('分析中按鈕停用並顯示「分析中…」；修改輸入內容會取消這次分析，不顯示過期結果', async () => {
    const input = await renderLoaded();
    fireEvent.change(input, { target: { value: 'https://evil-login.example/pay' } });
    fireEvent.click(screen.getByRole('button', { name: '查詢' }));

    expect(screen.getByRole('button', { name: '分析中…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('正在分析網址');

    // 使用者在分析中途改動網址，取消這次待顯示的結果
    fireEvent.change(input, { target: { value: 'https://example.org' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '查詢' })).toBeEnabled();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(verdictHeading()).not.toBeInTheDocument();
  });

  it('分析中再次送出表單（例如在輸入框按 Enter）不會重置計時器或重複觸發', async () => {
    const input = await renderLoaded();
    fireEvent.change(input, { target: { value: 'https://evil-login.example/pay' } });
    fireEvent.click(screen.getByRole('button', { name: '查詢' }));

    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.submit(input.closest('form')!);

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
  });

  it('使用者要求減少動態時，跳過分析等待直接顯示分析報告', async () => {
    mockReducedMotion();
    const input = await renderLoaded();
    fireEvent.change(input, { target: { value: 'https://evil-login.example/pay' } });
    fireEvent.click(screen.getByRole('button', { name: '查詢' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(verdictHeading()!.textContent).toBe('判定結果：已知惡意');
    expect(verdictHeading()).toHaveFocus();
  });
});
