# 駭你好：專案交接文件

> **快照時間**：2026-12-11，`main` @ `9c1b942`。沒有未合併的 PR，也沒有做到一半的分支。
>
> **開工前必讀**：`CLAUDE.md`（產品規格與視覺規範，以它為準）、`GLOSSARY.md`（術語）。repo 沒有 `AGENTS.md`／`GEMINI.md`，你的工具可能不會自動載入 `CLAUDE.md`，請主動讀。
>
> **最急的事**：線上的 URLhaus 資料從 12/7 起就沒有更新成功，見 [3. TODO 第 1 項](#todo-1urlhaus-抓取逾時線上故障尚未開-issue)。

## 1. 專案目標與核心架構

**目標**：給非資安人員的白話資安平台。兩大功能：**網址分析**（貼上網址 → 已知惡意／可疑／查無紀錄）與**最新情資**（AI 新聞摘要、近期正被攻擊的軟體）。

- 線上網站：<https://axjer.github.io/WhatTheHack/>
- Repo：`Axjer/WhatTheHack`（**公開**）

**技術棧**：React 19、React Router 8、Vite 8、Tailwind CSS 4、TypeScript 7、Vitest 5、Node 24。純靜態網站，部署在 GitHub Pages，沒有後端與資料庫。

### 目錄結構

```text
src/
├── main.tsx, App.tsx    進入點與路由
├── routes.ts            四個頁面的路徑（唯一來源）
├── analysis/            網址分析核心：純函式、不連網
├── pages/               HomePage、HeroCarousel、AnalyzePage、IntelPage、AboutPage、NotFoundPage
├── components/          NavBar、Footer、AnalysisReport、KevProducts 等
├── data/                資料檔的型別（kev／news／stats.ts）與載入函式（load*.ts）
├── index.css            design token（@theme）與所有動畫
├── styles.ts            共用互動樣式、buttonClass()
├── verdictLight.ts      燈號的文字與配色
└── time.ts              台灣時間格式、48 小時過期判斷
build/                   每日資料腳本：update-*.ts 負責抓取與寫檔，malicious-list／news／kev.ts 是可測試的邏輯
public/data/*.json       開發用的佔位資料；正式資料在部署時產生，不進 repo
.github/workflows/deploy.yml   唯一的 workflow：測試 → 更新資料 → 建置 → 部署
docs/daily-update.md     cron-job.org 觸發設定與 token 更換
docs/agents/             issue tracker、標籤、領域文件的用法
```

### 核心資料流

```text
觸發：cron-job.org 每天台灣 06:07（主要）、GitHub schedule（備援）、push 到 main
  ↓ deploy.yml
  URLhaus + OpenPhish + ThreatFox  → build/malicious-list.ts → malicious-urls.json、stats.json
  The Hacker News RSS → Gemini     → build/news.ts           → news.json
  CISA KEV                         → build/kev.ts            → kev.json
  ↓ vite build → GitHub Pages
瀏覽器：src/data/load*.ts 下載 JSON → 頁面
        使用者輸入 → src/analysis/analyzeUrl.ts 在瀏覽器內比對（不送出）→ 判定結果
```

**已部署的網站就是唯一的狀態儲存**：每次更新都從線上（`PREVIOUS_*_URL`）讀回「上一份」，來源抓不到時沿用，並據此計算保留期。改資料格式時要讀得懂線上的舊格式，否則歷史紀錄會遺失。

## 2. 已完成功能

以下全部已上線。**2026-12-11 驗證**：`npm test` 17 檔、322 個測試全過；`npm run build` 成功；線上四個頁面正常回應；最近一次部署成功。畫面外觀沒有自動測試，這次也沒有重新人工檢查。

| 功能 | 主要檔案 | 測試 |
|---|---|---|
| 網址分析 | `src/analysis/analyzeUrl.ts`、`sharedPlatforms.ts`、`urlShorteners.ts`；`src/pages/AnalyzePage.tsx`、`src/components/AnalysisReport.tsx` | `src/analysis/analyzeUrl.test.ts`、`src/pages/AnalyzePage.test.tsx` |
| 惡意網址清單（每日） | `build/update-malicious-list.ts`、`build/malicious-list.ts` | `build/malicious-list.test.ts` |
| AI 新聞摘要（每日） | `build/update-news.ts`、`build/news.ts`；`src/pages/IntelPage.tsx` | `build/news.test.ts`、`src/pages/IntelPage.test.tsx` |
| 正被攻擊的軟體 KEV（每日） | `build/update-kev.ts`、`build/kev.ts`；`src/components/KevProducts.tsx` | `build/kev.test.ts`、`src/pages/IntelPage.test.tsx` |
| 首頁 | `src/pages/HomePage.tsx`、`HeroCarousel.tsx`、`formatApproxCount.ts` | `src/pages/HomePage.test.tsx`、`formatApproxCount.test.ts`、`build/reveal-animation.test.ts` |
| 來源與說明頁 | `src/pages/AboutPage.tsx` | `src/pages/AboutPage.test.tsx` |
| 導覽列、頁尾、404 | `src/App.tsx`、`src/components/NavBar.tsx`、`Footer.tsx`、`src/pages/NotFoundPage.tsx` | `src/App.test.tsx`、`build/page-background.test.ts` |
| 子頁面靜態入口 | `vite.config.ts`、`build/static-entries.ts` | `build/static-entries.test.ts` |
| 色彩對比度檢查 | `build/contrast.ts` | `build/contrast.test.ts`、`build/color-tokens.test.ts` |

`build/update-*.ts` 與 `build/fetch.ts`（抓取與寫檔）沒有單元測試，靠每日部署的 log 驗證。

## 3. 目前進度與 TODO

**做到哪一步**：規格中的功能都已完成並上線。最後合併的是 PR #47（加入 ThreatFox）。剩下一個線上故障、收尾與效能。

### TODO 1：URLhaus 抓取逾時（線上故障，尚未開 issue）

- **現象**：最後一次成功是台灣時間 12/7 11:24，之後連續 7 次部署都是 `URLhaus：抓取失敗（TimeoutError）`。部署仍顯示成功，不看 log 不會發現。
- **影響**：URLhaus 占清單 92%（153,704／166,844 筆），停在 12/7：新的惡意網址比不到，已下線的仍判為已知惡意。網址分析頁正顯示「超過 48 小時沒有更新」。
- **線索**：`build/fetch.ts` 的 `TIMEOUT_MS` 是 60 秒，所有來源共用、沒有重試。故障前成功的那幾次，整個 `update-list` 步驟花 5–54 秒，已接近上限。
- **推測（未證實）**：`online.csv` 下載變慢，60 秒內抓不完。
- **建議**：在 `RequestOptions` 加上可個別設定的逾時，URLhaus 放寬到數分鐘並重試一次，log 印出耗時。整個 job 上限 20 分鐘，目前約 2 分鐘，有餘裕。
- **完成條件**：Actions log 的 URLhaus 那行不再出現「沿用上一份」。「筆數驟減」保護在資料過期 48 小時後會停用（現在就是），所以修好後要人工確認筆數合理（12/7 約 15 萬）。

### TODO 2：#10 無障礙與 SEO 收尾（`ready-for-agent`）

- **各頁 title／description**：還沒做。目前只有 `index.html` 一組，`vite.config.ts` 把同一份複製給每個子頁面。長尾關鍵字見 #10。
- **description 文案要改**：`index.html` 的「用白話告訴你能不能點」與 #3 的決定牴觸（查無紀錄不代表安全，不寫「能不能點」）。
- **對比度**：`build/color-tokens.test.ts` 沒涵蓋 `surface-hero` 底色與半透明文字（如 `text-surface-raised/80`）。
- **人工檢查**：1440px 與 390px 看四個頁面、全站鍵盤操作。

### TODO 3：#34 精簡惡意網址清單檔（`needs-triage`，動工前先請使用者決定格式）

- **現況**：`malicious-urls.json` 已達 38.0 MB（gzip 傳輸 4.2 MB），比 issue 寫的 27.8 MB 更大。ThreatFox 12/3 才上線、保留 30 天，還會再增加。
- **要改的檔案**：`build/malicious-list.ts`、`build/update-malicious-list.ts`、`src/data/loadMaliciousList.ts`，以及 `src/analysis/analyzeUrl.ts` 的型別。
- **注意**：新格式第一次部署時，`PREVIOUS_LIST_URL` 讀到的是舊格式，兩種都要能讀。
- **可一併處理**：`AnalyzePage.tsx` 在清單載完前會停用「查詢」鈕，但沒有任何載入提示。

### 其他

- **可關閉的 issue**（內容已完成，關閉前先問使用者）：#2、#3、#11、#46。
- **#1（總規格）部分過時**：例如仍寫 Claude Haiku、KEV 橫幅、燈號圖示。與 `CLAUDE.md` 不同時以 `CLAUDE.md` 為準；等 #10 完成再關。

## 4. 已知問題與踩坑紀錄

### 尚未解決

| 問題 | 說明 |
|---|---|
| URLhaus 抓取逾時 | 見 TODO 1 |
| 清單檔過大 | 見 TODO 3 |
| 換頁不會捲回頂端（讀程式碼推測，未實測） | 沒有捲動還原，只有 `AboutPage.tsx` 處理錨點；從頁尾 logo 回首頁時可能停在頁面中間 |
| cron-job.org 的 token 會到期 | 到期日沒有記在 repo，請問使用者。到期後收到 HTTP 401，只剩 GitHub schedule；處理方式見 `docs/daily-update.md` |
| GitHub Actions 的 Node 20 淘汰警告 | `deploy.yml` 的 actions 目前被強制以 Node 24 執行，尚不影響部署 |
| `deploy.yml` 的 KEV 註解過時 | 寫「近 7 天每天的新增筆數」，實際是近 30 天的產品清單 |

### 環境限制與陷阱

- **不要提交跑出來的資料**：`npm run update-*` 會覆寫有版控的 `public/data/*.json`（清單可達 38 MB）。測完執行 `git restore public/data`。
- **`.env` 沒有被 gitignore**，而 repo 是公開的。本機金鑰只能放 `.env.local`（符合 `*.local`）。
- **URLhaus 的網址含 Auth-Key**：不要把完整網址印進 log、issue 或 PR。
- **本機看到「超過 48 小時沒有更新」、情資頁沒有內容是正常的**：佔位資料就是這樣。
- **Tailwind 預設色盤已清空**（`--color-*: initial`）：`bg-white`、`text-gray-500` 等不會生效也不報錯，只能用 `src/index.css` 的 token。
- **`build/` 由 Node 直接執行 TypeScript**：它載入的檔案（含 `src/analysis/`、`src/time.ts`、`src/data/kev.ts`、`news.ts`）匯入時要帶 `.ts` 副檔名，也不能用 `enum` 等需要轉譯的語法；`tsc` 不會擋。
- **網站在子路徑 `/WhatTheHack/`**：資料檔路徑用 `import.meta.env.BASE_URL`，不要寫死 `/`。
- **ThreatFox API** 最多只給近 7 天，所以掉出後自行保留 30 天。

### 試過無效或已否決，不要重做

| 做法 | 結果 |
|---|---|
| URLhaus 抓 `recent.csv` | 只含近 30 天新增，漏掉仍在線上的舊網址，清單一週內從 9 萬掉到 2 萬（#32）→ 改用 `online.csv` |
| `target.push(...大陣列)` | 約 9 萬筆時 `RangeError`，部署失敗（PR #16）→ 用 `pushAll()` |
| 只靠 GitHub schedule | 常延遲約 6 小時、偶爾被丟掉（PR #24）→ 改由 cron-job.org 觸發 |
| 用瀏覽器預設快取讀資料檔 | 部署後新程式配到舊資料（PR #27）→ `loadJson` 用 `cache: 'no-cache'` |
| 輪播以一般 hover 判斷暫停 | 手機點擊後會一直停住 → 只認 `pointerType === 'mouse'` |
| 共用平台以網域比對 | GitLab 等整個服務被判成惡意（#46）→ 見 `sharedPlatforms.ts` |
| 加入 165 涉詐網站資料 | 政府主機可能擋 GitHub Actions，決定不加（#46） |
| Punycode、仿冒品牌警訊 | 已從五項縮減為三項（#5） |
| KEV 橫幅、趨勢圖；燈號 emoji | 都已移除（PR #25、#30） |

## 5. 關鍵指令與環境設定

需要 Node 24；操作 issue／PR 需要已登入的 `gh` CLI。

| 用途 | 指令 |
|---|---|
| 安裝 | `npm ci` |
| 開發 | `npm run dev` → <http://localhost:5173/WhatTheHack/> |
| 測試 | `npm test`（監看：`npm run test:watch`） |
| 型別檢查 | `npm run typecheck` |
| 建置／預覽 | `npm run build`（含型別檢查）／`npm run preview` |
| 更新資料 | `npm run update-list`、`npm run update-news`、`npm run update-kev` |
| 查看部署 | `gh run list`、`gh run view <id> --log` |

**部署**：push 到 `main` 就會自動部署，沒有測試環境。

### 環境變數

一般開發與測試**不需要任何金鑰**，只有更新資料的腳本會用到；缺金鑰時沿用上一份，不會失敗。

| 變數 | 用途 | 正式環境來源 |
|---|---|---|
| `URLHAUS_AUTH_KEY` | abuse.ch 金鑰，URLhaus 與 ThreatFox 共用 | GitHub Secrets |
| `GEMINI_API_KEY` | 新聞挑選與摘要（`gemini-3.5-flash-lite`） | GitHub Secrets |
| `PREVIOUS_LIST_URL`、`PREVIOUS_NEWS_URL`、`PREVIOUS_KEV_URL` | 上一份資料的網址；沒設時讀本機檔案 | `deploy.yml` 自動設定 |

腳本**不會**自動讀取 `.env`，要明確指定：

```powershell
node --env-file=.env.local build/update-news.ts
git restore public/data   # 測完還原佔位資料
```

## 6. 開發規範與偏好

### 產品底線（完整規則見 `CLAUDE.md`）

- **隱私**：使用者輸入的網址不得送出瀏覽器，不能接線上查詢 API。
- **判定結果**只有已知惡意、可疑、查無紀錄；不用綠色，也不說「安全」。
- **紅、黃、灰只用於判定結果**；燈號要同時有顏色與文字，不放 emoji。
- 畫面上的可疑網址一律 defang、不可點擊。
- 只做淺色模式；動畫只用原生 CSS 並支援 `prefers-reduced-motion`；不引入動畫套件。
- 用詞以 `GLOSSARY.md` 為準，包括程式命名與介面文案。

### 程式風格

- 沒有 ESLint／Prettier，照現有程式碼：2 空格、單引號、分號、結尾逗號。
- TypeScript strict；型別匯入用 `import type`。路由從 `react-router` 匯入，不是 `react-router-dom`。
- 元件檔 PascalCase，其他 camelCase，`build/` 用 kebab-case；測試放在原始檔旁邊（`*.test.ts(x)`）。
- 註解與測試名稱用**繁體中文**，註解寫「為什麼」。
- 邏輯寫成純函式，與抓取、寫檔分開；測試不連網，只測公開入口。`build/` 的測試開頭加 `// @vitest-environment node`。
- 互動元件用 `src/styles.ts` 的 `interactiveClass`／`buttonClass()`，不要各自重寫狀態樣式。
- 新增頁面：改 `src/routes.ts` 與 `src/App.tsx` 的 `pageElements`，靜態入口會自動產生。

### 工作流程

- 與使用者溝通一律用**繁體中文**。
- 一個 issue 一個分支（`issue-<編號>-<簡述>`）→ PR → `main`。commit 標題帶 issue 編號；PR 內文用 Summary／Evidence／Merge Danger 三段。
- **規格有變時，同一個 PR 內更新 `CLAUDE.md`**，並同步 issue 的驗收條件。
- `main` 沒有分支保護、合併即上線：合併前先跑 `npm test` 與 `npm run build`，並取得使用者同意。
- `.claude/settings.json` 的防護（金鑰掃描、擋危險 git 指令）**只在 Claude Code 生效**，換工具後請自行留意。
