import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  analyzeUrl,
  listSources,
  type AnalysisResult,
  type IndexedMaliciousList,
  type UrlAnalysis,
} from '../analysis/analyzeUrl';
import AnalysisReport from '../components/AnalysisReport';
import AnalyzingState from '../components/AnalyzingState';
import { loadMaliciousList } from '../data/loadMaliciousList';
import { prefersReducedMotion } from '../motion';
import { buttonClass, disableableClass } from '../styles';
import { formatTaipeiTime, isStale } from '../time';

/** 查詢時播放原生 SVG 分析動畫的時間（毫秒），略大於 index.css 中 .analyze-anim-* 總長（880ms）以免結尾被截斷 */
const ANALYZE_DURATION_MS = 900;

/** 清單的更新時間取最舊的來源：整份清單只算更新到最慢的那個來源 */
function oldestUpdate(list: IndexedMaliciousList): string | null {
  const times = listSources.flatMap((source) => list.sourceUpdatedAt[source] ?? []);
  return times.length ? times.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
}

/** 超過 48 小時沒更新（或從未成功更新）的來源 */
function staleSourcesOf(list: IndexedMaliciousList, now: number): string[] {
  return listSources.filter((source) => {
    const updatedAt = list.sourceUpdatedAt[source];
    return !updatedAt || isStale(updatedAt, now);
  });
}

/**
 * 網址分析頁：查詢卡 → 分析報告（簡述）→ 分析報告（詳細）。
 * 查詢卡在最上方（手機上一進來就看得到輸入框）。比對只在瀏覽器內進行；頁面只呈現網址分析模組的輸出。
 */
export default function AnalyzePage() {
  const [input, setInput] = useState('');
  const [analysis, setAnalysis] = useState<{ result: AnalysisResult; at: number } | null>(null);
  const [pending, setPending] = useState<{ result: UrlAnalysis; at: number } | null>(null);
  const [list, setList] = useState<IndexedMaliciousList | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const isAnalyzing = pending !== null;
  const result = analysis?.result;
  const notUrl = !isAnalyzing && result?.status === 'not-url';
  const listUpdatedAt = list && oldestUpdate(list);
  const staleSources = list ? staleSourcesOf(list, Date.now()) : [];

  useEffect(() => {
    let active = true;
    loadMaliciousList().then(
      (loaded) => {
        if (active) setList(loaded);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      setAnalysis(pending);
      setPending(null);
    }, ANALYZE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!list || isAnalyzing) return;
    const next = { result: analyzeUrl(input, list.index), at: Date.now() };
    if (next.result.status !== 'analyzed' || prefersReducedMotion()) {
      setPending(null);
      setAnalysis(next);
      return;
    }
    setAnalysis(null);
    setPending({ result: next.result, at: next.at });
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col px-4 py-6 md:px-6 md:py-12">
      <section aria-labelledby="analyze-title" className="rounded-xl bg-surface-raised p-5 shadow-sm md:p-6">
        <h1 id="analyze-title">網址分析</h1>
        <p className="mt-1 text-text-secondary">貼上可疑網址，我們會比對公開的惡意網址資料</p>

        <form onSubmit={handleSubmit} noValidate className="mt-4">
          <label htmlFor={inputId} className="sr-only">
            要查詢的網址
          </label>
          <div className="flex gap-3">
            {/* focus 時不加外框，改成邊框變深；outline-hidden 在 Windows 高對比模式下仍會顯示外框 */}
            <input
              id={inputId}
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://example.com"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                if (pending) setPending(null);
              }}
              aria-invalid={notUrl}
              aria-describedby={notUrl ? `${errorId} ${hintId}` : hintId}
              className="min-w-0 flex-1 rounded-lg border border-text-primary/20 bg-surface px-4 py-2.5 font-mono transition duration-200 placeholder:text-text-secondary hover:border-text-primary/40 outline-hidden focus-visible:border-text-primary"
            />
            <button
              type="submit"
              disabled={!list || isAnalyzing}
              className={`${buttonClass('primary', 'md')} ${disableableClass} min-w-28 shrink-0 px-6`}
            >
              {isAnalyzing ? '分析中…' : '查詢'}
            </button>
          </div>
          <p id={hintId} className="mt-2 text-sm text-text-secondary">
            只支援網址（<span className="font-mono">http://</span> 或 <span className="font-mono">https://</span>）
          </p>
          {/* 清單有好幾 MB：下載完之前不能查詢，說明原因 */}
          {!list && !loadFailed && (
            <p role="status" className="mt-1 text-sm text-text-secondary">
              正在載入惡意網址清單，完成後即可查詢…
            </p>
          )}
          {listUpdatedAt && (
            <p className="mt-1 text-sm text-text-secondary">清單更新於：{formatTaipeiTime(listUpdatedAt)}</p>
          )}
          {/* 提醒用主要文字色與帶藍的淺色底：紅黃灰只留給判定結果 */}
          {loadFailed && (
            <p role="alert" className="mt-2 rounded-lg bg-surface-sunken px-3 py-2 text-sm">
              無法載入惡意網址清單，請重新整理頁面再試一次。
            </p>
          )}
          {staleSources.length > 0 && (
            <p className="mt-2 rounded-lg bg-surface-sunken px-3 py-2 text-sm">
              {staleSources.join('、')} 已超過 48 小時沒有更新，判定結果可能不夠新。
            </p>
          )}

          {/* 不是網址：只給提示、不給燈號；用主要文字色，紅黃灰只留給判定結果 */}
          <div aria-live="polite">
            {notUrl && (
              <div id={errorId} className="mt-4 flex gap-3 rounded-lg bg-surface-sunken p-4">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-1 size-5 shrink-0 text-primary"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <circle cx="10" cy="10" r="8" />
                  <path d="M10 9v5M10 6v.01" strokeLinecap="round" />
                </svg>
                <div>
                  <p className="font-bold">請輸入網址</p>
                  <p className="mt-1 text-text-secondary">
                    一次只能查詢一個網址。請只貼網址本身（例如{' '}
                    <span className="font-mono">https://example.com</span>），不要包含其他文字。
                  </p>
                </div>
              </div>
            )}
          </div>
        </form>
      </section>

      {/* 固定存在於 DOM 的 live region，讓輔助科技在切換成「正在分析網址…」時可靠朗讀 */}
      <div aria-live="polite" className={pending ? 'mt-4 md:mt-6' : undefined}>
        {pending && <AnalyzingState defangedUrl={pending.result.defangedUrl} />}
      </div>
      {!pending && result?.status === 'analyzed' && (
        <div className="mt-4 md:mt-6">
          <AnalysisReport result={result} now={analysis!.at} />
        </div>
      )}
    </div>
  );
}
