<div align="center">

<h1 align="center">駭你好</h1>

給非資安人員的白話資安平台：查詢可疑網址，並閱讀白話版的最新資安情資。

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-%236E9F18?style=for-the-badge&logo=Vitest&logoColor=%23fcd703)
![Node.js](https://img.shields.io/badge/Node%20js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
<br />
![npm](https://img.shields.io/badge/npm-CB3837?style=for-the-badge&logo=npm&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-222222?style=for-the-badge&logo=GitHub%20Pages&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-D97757?style=for-the-badge&logo=claude&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google%20Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)

**[前往線上網站 →](https://axjer.github.io/WhatTheHack/)**

</div>

---

## 核心功能

### 1. 網址分析（`/analyze`）

貼上單一網址後，系統依固定順序檢查，停在第一個符合的步驟並給出對應的**判定結果**與**燈號**：

| 步驟 | 檢查項目                 | 判定結果     | 燈號 | 說明                                                                                                                                                   |
| ---- | ------------------------ | ------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | 是否出現在惡意網址清單中 | **已知惡意** | 紅燈 | 比對完整網址與網域。共用平台（如 `drive.google.com`、`github.io`）與短網址服務只比對完整網址；單人子網域架站平台若收錄整個子網域則該子網域底下皆符合。 |
| 2    | 是否符合至少一項警訊     | **可疑**     | 黃燈 | 自動檢查三項警訊：**直接使用 IP 位址**、**短網址服務**、**網域前含 `@`**（路徑中的 `@` 不算）。                                                        |
| 3    | 以上皆不符合             | **查無紀錄** | 灰燈 | **不代表網址安全**。系統刻意不使用綠燈，避免造成誤判。                                                                                                 |

- **防誤點與分層報告**：結果頁一律以 defang 格式（例如 `hxxps://bank[.]com@evil[.]com`）顯示網址且不可點擊；報告依序呈現「白話判斷 → 具體建議 → 技術細節（預設折疊）」。
- **隱私保護**：網址比對全部在使用者的瀏覽器內完成，輸入的網址不會傳送給本站或任何第三方，也不會被儲存。瀏覽器載入預先建置的 gzip 壓縮二進位 64-bit SHA-256 雜湊索引檔（`malicious-index.bin`）並透過二分搜尋完成比對。

### 2. 最新情資（`/intel`）

- **每日資安新聞摘要**：每日抓取 The Hacker News 過去 24 小時的新聞，由 Gemini 3.5 Flash-Lite 挑選 3 篇最具影響力的報導並產生 2–3 句繁體中文白話摘要，每篇標示「AI 摘要」並附上原文連結。
- **最近正被攻擊的軟體（CISA KEV）**：整理近 30 天美國網路安全機構（CISA）已被利用漏洞清單收錄的產品，合併同產品的多筆漏洞，將一般人常用的軟體與設備（如 Windows、Chrome、Apple、家用路由器）排在前面，並標示「已被用於勒索軟體攻擊」。

### 3. 來源與說明（`/about`）

以白話圖解說明網址分析的判定順序、最新情資整理方式、五個公開資料來源、隱私機制與免責聲明。

---

## 資料來源

本站串接五個公開來源，透過 GitHub Actions 每日自動更新，並在頁面上顯示最近更新時間（超過 48 小時未更新時主動提醒）：

| 來源                                                                     | 用途                 | 說明                                                    |
| ------------------------------------------------------------------------ | -------------------- | ------------------------------------------------------- |
| [URLhaus](https://urlhaus.abuse.ch/)                                     | 惡意網址清單         | abuse.ch 維護，收錄目前仍在線上散布惡意程式的網址       |
| [OpenPhish](https://openphish.com/)                                      | 惡意網址清單         | 自動偵測並收錄網路釣魚威脅情資的平台                    |
| [ThreatFox](https://threatfox.abuse.ch/)                                 | 惡意網址清單         | abuse.ch 維護，收錄資安研究人員通報的惡意程式網址與網域 |
| [The Hacker News](https://thehackernews.com/)                            | 最新情資（新聞）     | 資安新聞媒體，作為每日 AI 摘要的原文來源                |
| [CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) | 最新情資（漏洞軟體） | 美國 CISA 公布的 Known Exploited Vulnerabilities 清單   |

---

## 技術棧與架構

- **前端**：React 19、React Router 8、Vite 8、Tailwind CSS v4（OKLCH design tokens）、TypeScript 7
- **測試**：Vitest 5、Testing Library（包含單元測試、頁面測試、SEO 靜態入口測試與 WCAG AA 色彩對比度檢查）
- **資料更新與部署**：GitHub Actions（Node.js 24）、GitHub Pages、`@google/genai`、`zod`

### 資料流

```text
每日觸發：cron-job.org（台灣時間 06:07，主要）／ GitHub schedule（備援）／ push 到 main
  │
  ▼ .github/workflows/deploy.yml
  ├── npm test
  ├── npm run update-list   → URLhaus + OpenPhish + ThreatFox
  │                           → malicious-urls.json、malicious-index.bin、stats.json
  ├── npm run update-news   → The Hacker News RSS + Gemini 3.5 Flash-Lite → news.json
  ├── npm run update-kev    → CISA KEV（連續失敗時改抓 GitHub 官方副本）→ kev.json
  └── npm run build         → 建置靜態網站與各頁 HTML 入口 → 部署至 GitHub Pages
  │
  ▼ 瀏覽器
  ├── 下載 malicious-index.bin / stats.json / news.json / kev.json
  └── 使用者輸入網址 → src/analysis/analyzeUrl.ts 在本地比對（不送出）→ 顯示判定結果
```

> **容錯機制**：已部署的 GitHub Pages 靜態檔同時作為上一次更新的快照來源（`PREVIOUS_*_URL`）。若單一來源抓取失敗或無 API key，該來源會沿用上一份已部署的資料，不影響網站正常建置與上線。

---

## 目錄結構

```text
.
├── src/
│   ├── main.tsx, App.tsx     應用程式進入點與路由
│   ├── routes.ts             四個頁面的路徑、標題與描述（SEO 唯一來源）
│   ├── analysis/             網址正規化、defang、共用平台／短網址規則與判定邏輯（純函式）
│   ├── data/                 資料格式定義、二進位雜湊索引編解碼、瀏覽器端資料載入
│   ├── pages/                首頁、網址分析、最新情資、來源與說明、404 頁面
│   ├── components/           導覽列、頁尾、分析報告、KEV 產品清單等共用元件
│   ├── index.css             OKLCH design tokens（@theme）與原生 CSS 動畫
│   └── verdictLight.ts       燈號文字與配色定義
├── build/                    每日資料更新腳本（update-*.ts）、靜態 HTML 入口產生與色彩對比度檢查
├── public/data/              本地開發用的佔位資料（正式資料於部署時產生，不提交進 repo）
├── .github/workflows/        GitHub Pages 建置、資料更新與部署 workflow
├── docs/                     每日更新排程設定（daily-update.md）與協作說明
├── GLOSSARY.md               專案術語規範
└── CLAUDE.md                 產品規格與視覺設計規範
```

---

## 本地開發

### 環境需求

- Node.js 24+
- npm

### 安裝與啟動

```bash
npm ci
npm run dev
```

啟動後預設可透過 Vite 提供的本機網址預覽（注意：repo 內的 `public/data/` 為開發用佔位資料，因此本機預覽時情資頁沒有實際資料且可能顯示過期提醒）。

### 常用指令

| 指令                  | 說明                                                                           |
| --------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`         | 啟動本地開發伺服器                                                             |
| `npm run build`       | 執行 TypeScript 型別檢查並建置至 `dist/`（含各路由靜態 HTML 入口）             |
| `npm run preview`     | 預覽 `dist/` 建置結果                                                          |
| `npm run typecheck`   | 僅執行 `tsc --noEmit` 型別檢查                                                 |
| `npm test`            | 執行所有 Vitest 測試                                                           |
| `npm run test:watch`  | 以監看模式執行 Vitest 測試                                                     |
| `npm run update-list` | 更新惡意網址清單（`malicious-urls.json`、`malicious-index.bin`、`stats.json`） |
| `npm run update-news` | 更新每日資安新聞 AI 摘要（`news.json`）                                        |
| `npm run update-kev`  | 更新近 30 天 CISA KEV 產品統計（`kev.json`）                                   |

### 資料更新環境變數

手動執行 `update-*` 腳本或在 GitHub Actions 部署時使用以下環境變數（Secrets 請勿寫入程式碼）：

| 變數名稱            | 適用腳本      | 說明                                                              |
| ------------------- | ------------- | ----------------------------------------------------------------- |
| `URLHAUS_AUTH_KEY`  | `update-list` | abuse.ch 的 Auth-Key（URLhaus 與 ThreatFox 共用）                 |
| `GEMINI_API_KEY`    | `update-news` | Google AI Studio 取得的 Gemini API key                            |
| `PREVIOUS_LIST_URL` | `update-list` | 上一份已部署的 `malicious-urls.json` 網址（未設定時讀取本機檔案） |
| `PREVIOUS_NEWS_URL` | `update-news` | 上一份已部署的 `news.json` 網址（未設定時讀取本機檔案）           |
| `PREVIOUS_KEV_URL`  | `update-kev`  | 上一份已部署的 `kev.json` 網址（未設定時讀取本機檔案）            |

---

## 部署與每日排程

本專案透過 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 自動部署至 GitHub Pages。

若要在自己的 fork 啟用完整每日更新：

1. 在 GitHub Repo 的 **Settings → Pages** 將部署來源設為 **GitHub Actions**。
2. 在 **Settings → Secrets and variables → Actions** 設定 `URLHAUS_AUTH_KEY` 與 `GEMINI_API_KEY`。
3. 如需精準的每日定時觸發，可參考 [`docs/daily-update.md`](docs/daily-update.md) 設定 cron-job.org 呼叫 `workflow_dispatch`。

---

## 相關文件

- [`GLOSSARY.md`](GLOSSARY.md)：專案術語定義（判定結果、警訊、共用平台、燈號等）
- [`CLAUDE.md`](CLAUDE.md)：完整產品功能規則與視覺風格規範
- [`docs/daily-update.md`](docs/daily-update.md)：每日更新排程設定與 token 更換步驟

---

## 免責聲明

- 本站網址分析的判定結果僅供參考，依據公開的惡意網址清單與網址本身的警訊比對而來。
- 「查無紀錄」不代表網址安全；「可疑」與「已知惡意」亦不保證完全準確。
- 資料來源由第三方維護，本站無法保證內容之完整或即時。
- 最新情資之新聞摘要由 AI 產生，可能存在誤差，請以原文報導為準。
