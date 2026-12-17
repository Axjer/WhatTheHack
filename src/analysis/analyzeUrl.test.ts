import { describe, expect, it } from 'vitest';
import { decodeMaliciousIndex, encodeMaliciousIndex } from '../data/maliciousIndexFile';
import { analyzeUrl, type MaliciousEntry } from './analyzeUrl';

/** 假的惡意網址清單：不依賴真實資料 */
const fakeList: MaliciousEntry[] = [
  {
    url: 'https://evil.example/login',
    source: 'URLhaus',
    threat: 'malware',
    firstSeen: '2026-11-10T00:00:00Z',
    lastSeen: '2026-11-18T00:00:00Z',
  },
  {
    url: 'https://evil.example/login',
    source: 'OpenPhish',
    threat: 'phishing',
    firstSeen: '2026-11-08T00:00:00Z',
    lastSeen: '2026-11-15T00:00:00Z',
  },
  {
    url: 'http://www.Phish.example/',
    source: 'OpenPhish',
    threat: 'phishing',
    firstSeen: '2026-11-01T00:00:00Z',
    lastSeen: '2026-11-02T00:00:00Z',
  },
  {
    url: 'https://drive.google.com/file/d/bad-file/view',
    source: 'URLhaus',
    threat: 'malware',
    firstSeen: '2026-11-01T00:00:00Z',
    lastSeen: '2026-11-03T00:00:00Z',
  },
  {
    url: 'https://attacker.github.io/steal',
    source: 'OpenPhish',
    threat: 'phishing',
    firstSeen: '2026-11-01T00:00:00Z',
    lastSeen: '2026-11-04T00:00:00Z',
  },
];

function analyzed(input: string) {
  const result = analyzeUrl(input, fakeList);
  if (result.status !== 'analyzed') throw new Error(`「${input}」應該是網址`);
  return result;
}

describe('非網址輸入 → 請輸入網址', () => {
  it.each([
    ['空字串', ''],
    ['只有空白', '   '],
    ['一般文字', '你好'],
    ['英文單字', 'hello'],
    ['含網址的整段訊息', '您的包裹 https://evil.example/login 待領取'],
    ['網址前面黏著中文', '看這個evil.example'],
    ['多個網址（空白分隔）', 'https://a.example https://b.example'],
    ['多個網址（換行分隔）', 'https://a.example\nhttps://b.example'],
    ['多個網址（逗號分隔）', 'a.example,b.example'],
    ['多個網址（黏在一起）', 'https://a.examplehttps://b.example'],
    ['email', 'someone@example.com'],
    ['電話號碼', '0912-345-678'],
    ['小數', '3.14'],
    ['已 defang（hxxp）', 'hxxps://evil.example'],
    ['已 defang（[.]）', 'https://evil[.]example'],
    ['已 defang（無 scheme）', 'evil[.]example'],
    ['非 http(s) 的 scheme', 'ftp://evil.example'],
    ['javascript scheme', 'javascript:alert(1)'],
  ])('%s', (_, input) => {
    expect(analyzeUrl(input, fakeList)).toEqual({ status: 'not-url' });
  });

  it.each(['http://192.168.0.1/admin', 'https://example.org/wiki/駭客', 'https://台灣.tw', 'https://user@example.org'])(
    '%s 是網址',
    (input) => {
      expect(analyzeUrl(input, fakeList).status).toBe('analyzed');
    },
  );
});

describe('正規化', () => {
  it('沒有 scheme 時補上 http://', () => {
    expect(analyzed('example.org/path').normalizedUrl).toBe('http://example.org/path');
  });

  it.each([
    'https://example.org/path',
    '  https://example.org/path  ',
    'HTTPS://EXAMPLE.ORG/PATH',
    'https://www.example.org/path',
    'https://example.org/path/',
  ])('%s 與 https://example.org/path 等價', (input) => {
    expect(analyzed(input).normalizedUrl).toBe('https://example.org/path');
  });

  it('保留連接埠與查詢字串', () => {
    expect(analyzed('https://example.org:8080/a?b=1').normalizedUrl).toBe('https://example.org:8080/a?b=1');
  });
});

describe('完整網址與網域比對', () => {
  it('完整網址在清單中 → 已知惡意，列出每個來源的命中與時間', () => {
    const result = analyzed('https://evil.example/login');
    expect(result).toMatchObject({ verdict: 'known-malicious', match: 'full-url', domainReported: true });
    expect(result.sources).toEqual([
      { source: 'URLhaus', hit: true, lastSeen: '2026-11-18T00:00:00Z' },
      { source: 'OpenPhish', hit: true, lastSeen: '2026-11-15T00:00:00Z' },
      { source: 'ThreatFox', hit: false, lastSeen: null },
    ]);
    expect(result.threats).toEqual(['phishing', 'malware']);
    expect(result.firstSeen).toBe('2026-11-08T00:00:00Z');
    expect(result.lastSeen).toBe('2026-11-18T00:00:00Z');
  });

  it('比對不受格式小差異影響（大小寫、www.、結尾 /、有無 scheme、http 或 https）', () => {
    expect(analyzed('EVIL.example/login/').match).toBe('full-url');
    expect(analyzed('https://phish.example').match).toBe('full-url');
  });

  it('路徑不同但網域被收錄 → 已知惡意（網域相符）', () => {
    expect(analyzed('https://evil.example/other-page')).toMatchObject({
      verdict: 'known-malicious',
      match: 'domain',
      domainReported: true,
    });
  });

  it('不在清單中 → 所有來源都未命中', () => {
    const result = analyzed('https://example.org');
    expect(result).toMatchObject({
      verdict: 'no-record',
      match: null,
      domainReported: false,
      threats: [],
      firstSeen: null,
      lastSeen: null,
    });
    expect(result.sources).toEqual([
      { source: 'URLhaus', hit: false, lastSeen: null },
      { source: 'OpenPhish', hit: false, lastSeen: null },
      { source: 'ThreatFox', hit: false, lastSeen: null },
    ]);
  });

  it('只是網域名稱相似不算相符', () => {
    expect(analyzed('https://notevil.example/login').verdict).toBe('no-record');
  });
});

describe('共用平台只比對完整網址', () => {
  it('完整網址相符 → 已知惡意，但不算網域被通報', () => {
    expect(analyzed('https://drive.google.com/file/d/bad-file/view')).toMatchObject({
      verdict: 'known-malicious',
      match: 'full-url',
      sharedPlatform: true,
      domainReported: false,
    });
  });

  it('網域被收錄但完整網址不符 → 查無紀錄', () => {
    expect(analyzed('https://drive.google.com/file/d/my-report/view')).toMatchObject({
      verdict: 'no-record',
      sharedPlatform: true,
    });
  });

  it('共用平台的子網域也算共用平台', () => {
    expect(analyzed('https://attacker.github.io/steal').verdict).toBe('known-malicious');
    expect(analyzed('https://attacker.github.io/blog')).toMatchObject({ verdict: 'no-record', sharedPlatform: true });
  });

  describe('任何人都能上傳內容的大型服務：清單收錄其中一個網址，不會連累整個網域', () => {
    // 真實情況：URLhaus 收錄 gitlab.com 上的惡意檔案；ThreatFox 收錄竊密程式藏設定用的 Steam 個人頁、Telegram 頻道、Pastebin
    const list: MaliciousEntry[] = [
      'https://gitlab.com/attacker/payload/-/raw/main/a.exe',
      'https://bitbucket.org/attacker/repo/downloads/b.exe',
      'https://steamcommunity.com/profiles/76561199000000000',
      'https://t.me/dead_drop_channel',
      'https://pastebin.com/raw/abc123',
      'https://mega.nz/file/xyz',
      // 竊密程式把偷到的資料傳出去用的 Discord webhook 與 Telegram Bot API
      'https://discord.com/api/v10/channels/123/messages',
      'https://discordapp.com/api/webhooks/456/def',
      'https://api.telegram.org/bot123:abc/sendDocument',
      // 任何人都能建立的 Discord 邀請連結
      'https://discord.gg/scam-airdrop',
    ].map((url) => ({ url, source: 'ThreatFox', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' }));
    const verdictOf = (input: string) => {
      const result = analyzeUrl(input, list);
      return result.status === 'analyzed' ? result.verdict : null;
    };

    it.each([
      'https://gitlab.com/gitlab-org/gitlab',
      'https://bitbucket.org/atlassian/python-bitbucket',
      'https://steamcommunity.com/id/my-friend',
      'https://t.me/some_news_channel',
      'https://pastebin.com/raw/xyz789',
      'https://mega.nz/file/my-photos',
      'https://discord.com/invite/my-server',
      'https://discordapp.com/channels/1/2',
      'https://api.telegram.org/bot999:xyz/getMe',
      'https://discord.gg/my-study-group',
      'https://cdn.discordapp.com/attachments/1/2/notes.pdf',
    ])('同一服務的其他網址 → 查無紀錄（%s）', (input) => {
      expect(verdictOf(input)).toBe('no-record');
    });

    it('被收錄的那個網址本身 → 仍是已知惡意', () => {
      expect(verdictOf('https://steamcommunity.com/profiles/76561199000000000')).toBe('known-malicious');
      expect(verdictOf('https://t.me/dead_drop_channel')).toBe('known-malicious');
    });
  });

  describe('被收錄的是平台上某個使用者的整個子網域（只有網域、沒有路徑）', () => {
    const list: MaliciousEntry[] = [
      // ThreatFox 的網域型紀錄，例如架在 Cloudflare Pages 上的釣魚站
      { url: 'http://scam-shop.pages.dev', source: 'ThreatFox', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
      // 平台本身被收錄（資料來源出錯）：不能讓整個平台都變成已知惡意
      { url: 'http://pages.dev', source: 'ThreatFox', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
      { url: 'https://drive.google.com', source: 'URLhaus', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
      // 短網址服務的網域：一律只比對完整網址
      { url: 'http://bit.ly', source: 'URLhaus', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
    ];
    const analyzedWith = (input: string) => {
      const result = analyzeUrl(input, list);
      if (result.status !== 'analyzed') throw new Error(`「${input}」應該是網址`);
      return result;
    };

    it('子網域底下的任何網址 → 已知惡意（以網域相符）', () => {
      expect(analyzedWith('https://scam-shop.pages.dev/checkout?id=1')).toMatchObject({
        verdict: 'known-malicious',
        match: 'domain',
        sharedPlatform: true,
        domainReported: true,
      });
    });

    it('同一平台上的其他子網域不受影響', () => {
      expect(analyzedWith('https://my-blog.pages.dev/post')).toMatchObject({ verdict: 'no-record', domainReported: false });
    });

    it('平台本身的網域被收錄 → 仍只比對完整網址', () => {
      expect(analyzedWith('https://pages.dev/docs').verdict).toBe('no-record');
      expect(analyzedWith('https://drive.google.com/file/d/my-report/view').verdict).toBe('no-record');
    });

    it('子網域不是一人一個的平台（例如 MediaFire 多人共用的下載伺服器）→ 仍只比對完整網址', () => {
      const shared: MaliciousEntry[] = [
        { url: 'http://download1503.mediafire.com', source: 'ThreatFox', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
        { url: 'http://gist.github.com', source: 'ThreatFox', threat: 'malware', firstSeen: '2026-11-01T00:00:00Z', lastSeen: '2026-11-02T00:00:00Z' },
      ];
      const verdictOf = (input: string) => {
        const result = analyzeUrl(input, shared);
        return result.status === 'analyzed' ? result.verdict : null;
      };
      expect(verdictOf('https://download1503.mediafire.com/abc/my-homework.pdf')).toBe('no-record');
      expect(verdictOf('https://gist.github.com/someone/123')).toBe('no-record');
    });

    it('短網址服務的網域被收錄 → 仍只比對完整網址', () => {
      expect(analyzedWith('https://bit.ly/abc123')).toMatchObject({ verdict: 'suspicious', match: null });
    });
  });
});

describe('警訊', () => {
  const kindsOf = (input: string) => analyzed(input).warningSigns;

  it.each([
    ['IPv4', 'http://192.168.0.1/admin'],
    ['IPv6', 'http://[2001:db8::1]/login'],
  ])('直接使用 IP 位址（%s）', (_, input) => {
    expect(kindsOf(input)).toEqual(['ip-address']);
  });

  it('一般網域不算使用 IP 位址', () => {
    expect(kindsOf('https://example.org/192.168.0.1')).toEqual([]);
  });

  it.each(['https://bit.ly/3abcDEF', 'reurl.cc/AbCd12', 'https://lihi1.cc/xyz'])('短網址服務：%s', (input) => {
    expect(kindsOf(input)).toEqual(['url-shortener']);
  });

  it('網域只是含有短網址服務的名稱不算', () => {
    expect(kindsOf('https://notbit.ly.example/a')).toEqual([]);
  });

  it.each(['https://shopee-tw.vip/order', 'https://xn--80ak6aa92e.com', 'https://台灣.tw'])(
    '只檢查三項警訊：網域含品牌名稱或 Punycode 不算（%s）',
    (input) => {
      expect(analyzed(input)).toMatchObject({ verdict: 'no-record', warningSigns: [] });
    },
  );

  it('網址中含 @（@ 前面是障眼法）', () => {
    expect(kindsOf('http://bank.example@evil.example/login')).toEqual(['at-sign']);
    expect(kindsOf('https://user:pass@example.org')).toEqual(['at-sign']);
  });

  it('路徑或查詢字串中的 @ 不算', () => {
    expect(kindsOf('https://medium.com/@someone/post')).toEqual([]);
    expect(kindsOf('https://example.org/share?to=a@b.example')).toEqual([]);
  });

  it('@ 前面的文字不影響比對：仍以完整網址命中清單', () => {
    expect(analyzed('https://drive.google.com@drive.google.com/file/d/bad-file/view')).toMatchObject({
      verdict: 'known-malicious',
      match: 'full-url',
      warningSigns: ['at-sign'],
    });
  });

  it('同時符合多項警訊時全部列出，順序固定', () => {
    expect(kindsOf('http://shopee.example@192.168.0.1/login')).toEqual(['ip-address', 'at-sign']);
  });
});

describe('判定順序：惡意網址清單 → 警訊 → 查無紀錄', () => {
  it('不在清單中但符合警訊 → 可疑', () => {
    expect(analyzed('http://192.168.0.1/admin')).toMatchObject({ verdict: 'suspicious', match: null });
  });

  it('沒有任何警訊 → 查無紀錄', () => {
    expect(analyzed('https://example.org')).toMatchObject({ verdict: 'no-record', warningSigns: [] });
  });

  it('在清單中又符合警訊 → 仍是已知惡意，並列出符合的警訊', () => {
    const list: MaliciousEntry[] = [
      {
        url: 'http://192.168.0.1/admin',
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-10T00:00:00Z',
        lastSeen: '2026-11-18T00:00:00Z',
      },
    ];
    const result = analyzeUrl('http://192.168.0.1/admin', list);
    expect(result).toMatchObject({
      verdict: 'known-malicious',
      warningSigns: ['ip-address'],
    });
  });

  it('短網址只比對完整網址：同一服務的其他短網址不會因此被判為已知惡意', () => {
    const list: MaliciousEntry[] = [
      {
        url: 'https://bit.ly/evil123',
        source: 'URLhaus',
        threat: 'malware',
        firstSeen: '2026-11-10T00:00:00Z',
        lastSeen: '2026-11-18T00:00:00Z',
      },
    ];
    expect(analyzeUrl('https://bit.ly/evil123', list)).toMatchObject({ verdict: 'known-malicious' });
    expect(analyzeUrl('https://bit.ly/other', list)).toMatchObject({ verdict: 'suspicious', domainReported: false });
  });
});

describe('defang 輸出', () => {
  it.each([
    ['https://evil.example/login', 'hxxps://evil[.]example/login'],
    ['evil.example', 'hxxp://evil[.]example'],
    ['https://a.b.example/x.html?y=1.2', 'hxxps://a[.]b[.]example/x.html?y=1.2'],
    ['http://192.168.0.1/admin', 'hxxp://192[.]168[.]0[.]1/admin'],
  ])('%s → %s', (input, defanged) => {
    expect(analyzed(input).defangedUrl).toBe(defanged);
  });

  it('網址拆解：協定、defang 後的網域、路徑', () => {
    expect(analyzed('https://Evil-Login.example:8443/Pay?x=1').parts).toEqual({
      protocol: 'https',
      host: 'evil-login[.]example:8443',
      path: '/pay?x=1',
    });
    expect(analyzed('evil.example').parts.path).toBe('/');
  });

  it('defang 後的網址不是可輸入的網址', () => {
    expect(analyzeUrl(analyzed('https://evil.example/login').defangedUrl, fakeList)).toEqual({ status: 'not-url' });
  });
});

describe('二進位雜湊索引比對（MaliciousIndex）', () => {
  const entries: MaliciousEntry[] = [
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
      url: 'https://evil-login.example/other',
      source: 'ThreatFox',
      threat: 'malware',
      firstSeen: '2026-11-01T00:00:00.000Z',
      lastSeen: '2026-11-19T00:00:00.000Z',
    },
    {
      url: 'https://drive.google.com/file/d/fake/view',
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: '2026-11-12T00:00:00.000Z',
      lastSeen: '2026-11-16T00:00:00.000Z',
    },
    {
      url: 'http://scam-shop.pages.dev',
      source: 'ThreatFox',
      threat: 'malware',
      firstSeen: '2026-11-05T00:00:00.000Z',
      lastSeen: '2026-11-17T00:00:00.000Z',
    },
    {
      url: 'https://path-only.pages.dev/phish',
      source: 'OpenPhish',
      threat: 'phishing',
      firstSeen: '2026-11-05T00:00:00.000Z',
      lastSeen: '2026-11-17T00:00:00.000Z',
    },
    {
      url: 'https://bit.ly/evil123',
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: '2026-11-10T00:00:00.000Z',
      lastSeen: '2026-11-18T00:00:00.000Z',
    },
    {
      url: 'http://192.168.0.1/admin',
      source: 'URLhaus',
      threat: 'malware',
      firstSeen: '2026-11-10T00:00:00.000Z',
      lastSeen: '2026-11-18T00:00:00.000Z',
    },
  ];
  const decoded = decodeMaliciousIndex(
    encodeMaliciousIndex({
      sourceUpdatedAt: { URLhaus: '2026-12-10T00:00:00.000Z', OpenPhish: null, ThreatFox: null },
      entries,
    }),
  )!;

  it.each([
    ['多來源完整網址命中', 'https://evil-login.example/pay'],
    ['同網域其他路徑命中', 'https://evil-login.example/unknown'],
    ['含 @ 仍比對完整網址並標警訊', 'https://bank.example@evil-login.example/pay'],
    ['共用平台完整網址命中', 'https://drive.google.com/file/d/fake/view'],
    ['共用平台同網域其他路徑查無紀錄', 'https://drive.google.com/file/d/normal/view'],
    ['單人子網域整個子網域收錄時以網域命中', 'https://scam-shop.pages.dev/checkout'],
    ['單人子網域只收錄特定路徑時其他路徑查無紀錄', 'https://path-only.pages.dev/home'],
    ['短網址完整網址命中', 'https://bit.ly/evil123'],
    ['短網址其他路徑只標可疑', 'https://bit.ly/other'],
    ['IP 網址命中同時列出警訊', 'http://192.168.0.1/admin'],
    ['查無紀錄', 'https://safe.example/page'],
  ])('%s（%s）：與原始陣列比對結果完全一致', (_, input) => {
    expect(analyzeUrl(input, decoded.index)).toEqual(analyzeUrl(input, entries));
  });
});
