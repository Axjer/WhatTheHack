/**
 * 子網域一人（或一個專案）一個的架站平台：`scam-shop.pages.dev` 整個都屬於同一個人。
 * 清單收錄的是這類平台上的整個子網域（只有網域、沒有路徑）時，該子網域底下的網址以網域比對。
 * 子網域是平台自己的服務或多人共用的平台不放這裡（放在 sharedPlatforms 的其他分類），例如
 * `gist.github.com`、`download1503.mediafire.com`、`public-api.wordpress.com`，以及整個公司共用一個子網域的 `sharepoint.com`。
 * 一律小寫、不含 `www.`。
 */
export const perUserSubdomainPlatforms: readonly string[] = [
  // Google
  'web.app',
  'firebaseapp.com',
  'blogspot.com',
  // 網站託管
  'github.io',
  'gitlab.io',
  'netlify.app',
  'vercel.app',
  'pages.dev',
  'workers.dev',
  'herokuapp.com',
  'glitch.me',
  // 架站
  'wixsite.com',
  'notion.site',
];

/**
 * 共用平台：允許任何人上傳內容的網域（見 GLOSSARY.md）。
 * 其上的網址只依完整網址判定；列出的網域本身與它的所有子網域都算（例如 `github.io` 含 `someone.github.io`）。
 * 包含上面子網域一人一個的平台，只維護一份。一律小寫、不含 `www.`。
 */
export const sharedPlatforms: readonly string[] = [
  ...perUserSubdomainPlatforms,
  // Google
  'drive.google.com',
  'docs.google.com',
  'sites.google.com',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  // Microsoft
  'onedrive.live.com',
  'sharepoint.com',
  'blob.core.windows.net',
  // 程式碼託管
  'github.com',
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
  'gitlab.com',
  'bitbucket.org',
  // 檔案分享與架站
  'dropbox.com',
  'dl.dropboxusercontent.com',
  'mediafire.com',
  'mega.nz',
  'wordpress.com',
  'weebly.com',
  // 社群與貼文：惡意程式常把設定藏在個人頁或貼文裡（ThreatFox 會收錄這類網址），不能因此連累整個服務
  'steamcommunity.com',
  't.me',
  'telegram.me',
  'telegra.ph',
  'pastebin.com',
  // 竊密程式把偷到的資料傳出去用的 Discord webhook、Telegram Bot API（ThreatFox 會收錄這類網址）；
  // discordapp.com 也涵蓋放檔案的 cdn.discordapp.com
  'discord.com',
  'discord.gg', // 任何人都能建立的邀請連結
  'discordapp.com',
  'discordapp.net',
  'api.telegram.org',
];
