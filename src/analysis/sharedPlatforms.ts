/**
 * 共用平台：允許任何人上傳內容的網域（見 GLOSSARY.md）。
 * 其上的網址只依完整網址判定；列出的網域本身與它的所有子網域都算（例如 `github.io` 含 `someone.github.io`）。
 * 一律小寫、不含 `www.`。
 */
export const sharedPlatforms: readonly string[] = [
  // Google
  'drive.google.com',
  'docs.google.com',
  'sites.google.com',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  'web.app',
  'firebaseapp.com',
  'blogspot.com',
  // Microsoft
  'onedrive.live.com',
  'sharepoint.com',
  'blob.core.windows.net',
  // 程式碼與網站託管
  'github.io',
  'github.com',
  'raw.githubusercontent.com',
  'gitlab.io',
  'netlify.app',
  'vercel.app',
  'pages.dev',
  'workers.dev',
  'herokuapp.com',
  'glitch.me',
  // 檔案分享與架站
  'dropbox.com',
  'dl.dropboxusercontent.com',
  'mediafire.com',
  'cdn.discordapp.com',
  'wordpress.com',
  'wixsite.com',
  'weebly.com',
  'notion.site',
];

/**
 * 子網域一人（或一個專案）一個的架站平台：`scam-shop.pages.dev` 整個都屬於同一個人。
 * 清單收錄的是這類平台上的整個子網域（只有網域、沒有路徑）時，該子網域底下的網址以網域比對。
 * 不列子網域是平台自己的服務或多人共用的平台，例如 `gist.github.com`、`download1503.mediafire.com`、
 * `public-api.wordpress.com`，以及整個公司共用一個子網域的 `sharepoint.com`。
 * 每個都必須也在 sharedPlatforms 裡。
 */
export const perUserSubdomainPlatforms: readonly string[] = [
  'web.app',
  'firebaseapp.com',
  'blogspot.com',
  'github.io',
  'gitlab.io',
  'netlify.app',
  'vercel.app',
  'pages.dev',
  'workers.dev',
  'herokuapp.com',
  'glitch.me',
  'wixsite.com',
  'notion.site',
];
