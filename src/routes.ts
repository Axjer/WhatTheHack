/** 瀏覽器分頁與搜尋結果顯示的標題與描述 */
export type PageMeta = { title: string; description: string };

/**
 * 網站的四個頁面，依導覽列順序排列。
 * 標題與描述自然帶入長尾關鍵字（「網址安全查詢」等，見 #10）；不寫「能不能點」這類保證，查無紀錄不代表安全。
 */
export const pages = [
  {
    path: '/',
    label: '首頁',
    title: '駭你好｜網址安全查詢，用白話看懂資安',
    description:
      '收到可疑連結，不確定「這個網址可以點嗎」？駭你好提供免費的網址安全查詢與防詐騙網址檢查，用白話說明判定結果，並每天整理最新資安情資。',
  },
  {
    path: '/analyze',
    label: '網址分析',
    title: '網址分析：這個網址可以點嗎？可疑連結測試｜駭你好',
    description:
      '貼上網址就能做可疑連結測試與防詐騙網址檢查：比對每日更新的惡意網址清單，並檢查常見警訊。比對全部在你的瀏覽器內完成，輸入的網址不會送出。',
  },
  {
    path: '/intel',
    label: '最新情資',
    title: '最新情資：白話資安新聞與正被攻擊的軟體｜駭你好',
    description:
      '每天用白話整理重要的資安新聞，並列出近 30 天正被攻擊的軟體。收到可疑連結時，也可以用本站的網址安全查詢。',
  },
  {
    path: '/about',
    label: '來源與說明',
    title: '來源與說明：防詐騙網址檢查怎麼判定｜駭你好',
    description:
      '說明駭你好的網址安全查詢怎麼判定已知惡意、可疑與查無紀錄，資料從哪裡來，以及你輸入的網址會怎麼處理。',
  },
] as const satisfies readonly (PageMeta & { path: string; label: string })[];

/** 未知路徑（404） */
export const notFoundPage: PageMeta = {
  title: '找不到這個頁面｜駭你好',
  description: '這個網址沒有對應的頁面。駭你好是給非資安人員的白話資安平台，提供網址分析與最新情資。',
};

/** 導覽列列出的頁面：首頁由 logo 進入，不另列連結 */
export const navPages = pages.filter(({ path }) => path !== '/');

export type PagePath = (typeof pages)[number]['path'];
