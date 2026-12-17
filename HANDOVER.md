# 駭你好：專案交接文件

> **快照時間**：2026-12-11，PR #51 上線之後。沒有做到一半的工作。
>
> **開工前必讀**：`CLAUDE.md`（產品規格與視覺規範，以它為準）、`GLOSSARY.md`（術語）。repo 沒有 `AGENTS.md`／`GEMINI.md`，你的工具可能不會自動載入 `CLAUDE.md`，請主動讀。
>
> **目前沒有線上故障**。下一步見 [3. TODO](#3-目前進度與-todo)。

## 1. 專案目標與核心架構

**目標**：給非資安人員的白話資安平台。兩大功能：**網址分析**（貼上網址 → 已知惡意／可疑／查無紀錄）與**最新情資**（AI 新聞摘要、近期正被攻擊的軟體）。

- 線上網站：<https://axjer.github.io/WhatTheHack/>
- Repo：`Axjer/WhatTheHack`（**公開**）

**技術棧**：React 19、React Router 8、Vite 8、Tailwind CSS 4、TypeScript 7、Vitest 5、Node 24。純靜態網站，部署在 GitHub Pages，沒有後端與資料庫。

### 目錄結構

```text
src/
├── main.tsx, App.tsx    進入點與路由
├── routes.ts            四個頁面的路徑、標題與描述（唯一來源）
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
  URLhaus + OpenPhish + ThreatFox  → build/malicious-list.ts → malicious-urls.json、malicious-index.bin、stats.json
  The Hacker News RSS → Gemini     → build/news.ts           → news.json
  CISA KEV                         → build/kev.ts            → kev.json
  ↓ vite build → GitHub Pages
瀏覽器：src/data/load*.ts 下載 JSON → 頁面
        使用者輸入 → src/analysis/analyzeUrl.ts 在瀏覽器內比對（不送出）→ 判定結果
```

**已部署的網站就是唯一的狀態儲存**：每次更新都從線上（`PREVIOUS_*_URL`）讀回「上一份」，來源抓不到時沿用，並據此計算保留期。改資料格式時要讀得懂線上的舊格式，否則歷史紀錄會遺失。

## 2. 已完成功能

以下全部已上線。**2026-12-11 驗證**：`npm test` 19 檔、382 個測試全過；`npm run build` 成功；線上四個頁面正常回應；最近一次部署成功。畫面外觀沒有自動測試，PR #51 曾用 Chrome 在 1440px 與 390px 檢查四個頁面與鍵盤操作。

| 功能 | 主要檔案 | 測試 |
|---|---|---|
| 網址分析 | `src/analysis/analyzeUrl.ts`、`sharedPlatforms.ts`、`urlShorteners.ts`；`src/pages/AnalyzePage.tsx`、`src/components/AnalysisReport.tsx` | `src/analysis/analyzeUrl.test.ts`、`src/pages/AnalyzePage.test.tsx` |
| 惡意網址清單（每日） | `build/update-malicious-list.ts`、`build/malicious-list.ts` | `build/malicious-list.test.ts` |
| AI 新聞摘要（每日） | `build/update-news.ts`、`build/news.ts`；`src/pages/IntelPage.tsx` | `build/news.test.ts`、`src/pages/IntelPage.test.tsx` |
| 正被攻擊的軟體 KEV（每日） | `build/update-kev.ts`、`build/kev.ts`；`src/components/KevProducts.tsx` | `build/kev.test.ts`、`src/pages/IntelPage.test.tsx` |
| 首頁 | `src/pages/HomePage.tsx`、`HeroCarousel.tsx`、`formatApproxCount.ts` | `src/pages/HomePage.test.tsx`、`formatApproxCount.test.ts`、`build/reveal-animation.test.ts` |
| 來源與說明頁 | `src/pages/AboutPage.tsx` | `src/pages/AboutPage.test.tsx` |
| 導覽列、頁尾、404 | `src/App.tsx`、`src/components/NavBar.tsx`、`Footer.tsx`、`src/pages/NotFoundPage.tsx` | `src/App.test.tsx`、`build/page-background.test.ts` |
| 各頁的靜態 HTML 與標題、描述（SEO） | `src/routes.ts`（文案）、`vite.config.ts`、`build/static-entries.ts`、`src/components/DocumentMeta.tsx` | `build/static-entries.test.ts`、`src/App.test.tsx` |
| 色彩對比度檢查 | `build/contrast.ts` | `build/contrast.test.ts`、`build/color-tokens.test.ts` |

`build/update-*.ts` （抓取與寫檔）沒有單元測試，靠每日部署的 log 驗證。

## 3. 目前進度與 TODO

**做到哪一步**：規格中的功能都已完成並上線。最近完成的是 PR #51（#10：各頁標題與描述、無障礙收尾）。剩下清單載入效能（#34）。

### TODO 1：#34 惡意網址清單二進位雜湊索引（待實測驗證後收尾）

- **已完成**：新增二進位雜湊索引檔 `malicious-index.bin`（gzip 包裝的 `WTH1` 64-bit SHA-256 雜湊表，見 `src/data/maliciousIndexFile.ts`），瀏覽器改由 `loadMaliciousList.ts` 載入並自動解壓，直接交由 `analyzeUrl` 二分搜尋比對；`malicious-urls.json` 仍保留給每日 CI 的 `PREVIOUS_LIST_URL`（相容新舊格式）。
- **本機實測（2026-12-17 線上 250,984 筆）**：瀏覽器下載檔從原始 28.90 MB（GitHub Pages gzip 4.18 MB）降至 **2.37 MB**（未壓縮二進位 3.51 MB）；Node 端 `DecompressionStream` 解壓＋解碼＋首次查詢從 ~421 ms 降至 **~36 ms**（首次 `analyzeUrl` 查詢從 369 ms 降至 **0.17 ms**），808 筆抽樣網址與網域變體比對結果 0 誤差。
- **待驗證**：在手機或 DevTools Slow 4G＋CPU 4x 降速下實測改版前後的第一次分析時間，並補回 issue #34 完成條件。

### TODO 2：輪播指示線要不要加深（請使用者決定）

- 沒輪到的那條指示線（`src/pages/HeroCarousel.tsx`）對比約 1.35:1，低於 WCAG AA 對非文字元件的 3:1；手機上看得到的換張控制只有它。
- `CLAUDE.md` 的規格是「其他是淡色」，所以 #10 沒有改。要改時規格一起更新。

### TODO 3：留意 URLhaus 下載時間

- **背景**：12/7–12/11 因 60 秒逾時而停止更新。原因是下載太慢：12/11 恢復時，整個 `update-list` 步驟花了約 4 分 35 秒（同日 PR #51 部署時約 4 分 48 秒）。
- **目前設定**：每次最多 8 分鐘、失敗再試一次（`build/update-malicious-list.ts`）；`deploy.yml` 的 job 上限 30 分鐘，要容得下兩次，調整時兩邊一起改。
- **怎麼看**：任何來源沒更新到，Actions 執行頁面會顯示警告（部署仍算成功）；log 的「N 秒、已下載 M MB」可分辨是下載太慢（有數字）還是伺服器沒回應（0 MB）。Node 的 `fetch` 另有「5 分鐘內沒收到回應標頭就中斷」的內建限制，屬於後者時加長逾時沒有用。

### TODO 4：製作書面簡報（大綱已擬，尚未開始製作）

- **需求**：介紹本專案的書面簡報，讓人自己讀、不上台講，所以不放 Demo、講稿與問答。每頁標題直接寫結論，配截圖與完整說明。讀者與頁數限制使用者沒有說。
- **建議做法（使用者尚未確認）**：做成 PowerPoint，配色沿用網站的冷白與深藍；依下表共 11 頁。

| # | 頁面標題 | 內文 | 圖 |
|---|---|---|---|
| 1 | 駭你好：給一般人的白話資安平台 | 一句話介紹、姓名、網站連結 | 首頁截圖 |
| 2 | 資安資訊很多，但一般人看不懂 | 三個痛點：怕誤點、術語看不懂、跟不上消息 | 三欄圖示 |
| 3 | 我們用兩個功能解決 | 網址分析、最新情資，各對應哪些痛點 | 痛點與功能對照圖 |
| 4 | 貼上網址，就知道有沒有風險 | 使用步驟；報告分三層：白話判斷、具體建議、技術細節 | 分析結果截圖，加標註 |
| 5 | 三種結果，依固定順序判定 | 在清單中是已知惡意；符合警訊是可疑；都沒有是查無紀錄 | 流程圖 |
| 6 | 每天用白話整理資安大事 | AI 挑 3 篇新聞寫摘要並附原文；列出正被攻擊的軟體 | 情資頁截圖，加標註 |
| 7 | 五個公開來源，每天自動更新 | 惡意網址：URLhaus、OpenPhish、ThreatFox；新聞：The Hacker News；漏洞：CISA KEV | 資料流程圖 |
| 8 | 三個關鍵設計決定 | 沒有綠燈：查無紀錄不代表安全<br>不送出網址：在瀏覽器內比對，保護隱私<br>共用平台只比對完整網址：避免誤判整個 Google Drive | 「決定／原因」表格 |
| 9 | 純靜態網站，不需要後端 | React、Vite、Tailwind、GitHub Actions、GitHub Pages；382 個自動測試（製作時重新確認數字） | 架構圖 |
| 10 | 開發中最大的問題：資料突然少了七成 | URLhaus 從約 9 萬筆掉到約 2 萬筆 → 追查原因 → 改抓仍在線上的網址 → 加上驟減保護（#32） | 問題、原因、解法三格圖 |
| 11 | 限制與未來 | 限制：只認得已收錄的網址和三項警訊，AI 摘要可能出錯<br>未來：縮小清單檔、加快載入（#34） | 兩欄對照 |

- **重點**：第 8、10 頁寫細，最能看出設計思考。有頁數限制時，先合併 2、3 頁，再合併 7、9 頁。
- **截圖用線上網站**：本機是佔位資料，會顯示過期提醒，情資頁也沒有內容。

### 其他

- **開啟中的 issue 只剩 #34 與 #1**。#34 還沒完成，不要關。
- **#1（總規格）部分過時**：例如仍寫 Claude Haiku、KEV 橫幅、燈號圖示。與 `CLAUDE.md` 不同時以 `CLAUDE.md` 為準；#10 已完成，關閉前先問使用者。

## 4. 已知問題與踩坑紀錄

### 尚未解決

| 問題 | 說明 |
|---|---|
| URLhaus 下載慢 | 已放寬逾時，仍可能再變慢，見 TODO 3 |
| cron-job.org 的 token 會到期 | 到期日沒有記在 repo，請問使用者。到期後收到 HTTP 401，只剩 GitHub schedule；處理方式見 `docs/daily-update.md` |

### 環境限制與陷阱

- **不要提交跑出來的資料**：`npm run update-*` 會覆寫有版控的 `public/data/*.json`（清單可達 27 MB）。測完執行 `git restore public/data`。
- **`.env` 沒有被 gitignore**，而 repo 是公開的。本機金鑰只能放 `.env.local`（符合 `*.local`）。
- **URLhaus 的網址含 Auth-Key**：不要把完整網址印進 log、issue 或 PR。
- **本機看到「超過 48 小時沒有更新」、情資頁沒有內容是正常的**：佔位資料就是這樣。
- **Tailwind 預設色盤已清空**（`--color-*: initial`）：`bg-white`、`text-gray-500` 等不會生效也不報錯，只能用 `src/index.css` 的 token。
- **`build/` 由 Node 直接執行 TypeScript**：它載入的檔案（含 `src/analysis/`、`src/time.ts`、`src/data/kev.ts`、`news.ts`、`maliciousListFile.ts`、`maliciousIndexFile.ts`、`sha256.ts`）匯入時要帶 `.ts` 副檔名，也不能用 `enum` 等需要轉譯的語法；`tsc` 不會擋。
- **網站在子路徑 `/WhatTheHack/`**：資料檔路徑用 `import.meta.env.BASE_URL`，不要寫死 `/`。
- **ThreatFox API** 最多只給近 7 天，所以掉出後自行保留 30 天。

### 試過無效或已否決，不要重做

| 做法 | 結果 |
|---|---|
| URLhaus 抓 `recent.csv` | 只含近 30 天新增，漏掉仍在線上的舊網址，清單一週內從 9 萬掉到 2 萬（#32）→ 改用 `online.csv` |
| URLhaus 沿用 60 秒逾時 | 下載要數分鐘，連續失敗 4 天（PR #49）→ 8 分鐘加重試 |
| `target.push(...大陣列)` | 約 9 萬筆時 `RangeError`，部署失敗（PR #16）→ 用 `pushAll()` |
| 只靠 GitHub schedule | 常延遲約 6 小時、偶爾被丟掉（PR #24）→ 改由 cron-job.org 觸發 |
| 用瀏覽器預設快取讀資料檔 | 部署後新程式配到舊資料（PR #27）→ `loadJson` 用 `cache: 'no-cache'` |
| 輪播以一般 hover 判斷暫停 | 手機點擊後會一直停住 → 只認 `pointerType === 'mouse'` |
| 共用平台以網域比對 | GitLab 等整個服務被判成惡意（#46）→ 見 `sharedPlatforms.ts` |
| 網址輸入框邊框加深到 3:1、focus 用藍色外框 | 使用者覺得不好看（PR #51）→ 平常維持淡邊框，focus 時邊框變深 |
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
