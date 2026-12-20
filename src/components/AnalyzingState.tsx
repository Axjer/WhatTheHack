import { useId, type CSSProperties } from 'react';

function delay(seconds: number): CSSProperties {
  return { '--delay': `${seconds}s` } as CSSProperties;
}

/** 驗證分枝路徑：從網址列底部連到三個情資來源節點（URLhaus、OpenPhish、ThreatFox） */
const branchPaths = [
  'M140 52 V66 Q140 72 134 72 H74 Q68 72 68 78 V88',
  'M140 52 V88',
  'M140 52 V66 Q140 72 146 72 H206 Q212 72 212 78 V88',
] as const;

const sourceNodes = [68, 140, 212] as const;

type AnalyzingStateProps = {
  /** 已 defang 的網址：畫面一律不顯示原始網址 */
  defangedUrl: string;
};

/**
 * 查詢網址時的原生 SVG 分析動畫：
 * 網址三段結構（協定／網域／路徑）被掃描光束與檢視鏡片掃過，同時向下分流至三個情資來源節點比對。
 * 全程只用主色深藍與海軍藍，不使用判定結果的燈號顏色；動態由 index.css 的原生 CSS keyframes 控制。
 */
export default function AnalyzingState({ defangedUrl }: AnalyzingStateProps) {
  const uid = useId();
  const clipId = `${uid}-url-clip`;
  const beamGradId = `${uid}-beam-grad`;

  return (
    <section
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col items-center rounded-xl bg-surface-raised px-5 py-7 text-center shadow-sm md:px-6 md:py-9"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 280 124"
        className="w-full max-w-[280px] overflow-visible"
        fill="none"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="21" y="13" width="238" height="38" rx="9" />
          </clipPath>
          <linearGradient id={beamGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        {/* 三條比對路徑（底軌 + 依序流過的主色光線） */}
        {branchPaths.map((d, index) => (
          <g key={d}>
            <path d={d} stroke="var(--color-primary)" strokeOpacity="0.16" strokeWidth="1.5" />
            <path
              d={d}
              pathLength={1}
              strokeDasharray="1"
              stroke="var(--color-primary)"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="analyze-anim-trace"
              style={delay(0.16 + index * 0.12)}
            />
          </g>
        ))}

        {/* 三個來源節點 */}
        {sourceNodes.map((cx, index) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy={98}
              r="10"
              stroke="var(--color-primary)"
              strokeWidth="1.5"
              className="analyze-anim-ring opacity-0"
              style={delay(0.42 + index * 0.12)}
            />
            <circle
              cx={cx}
              cy={98}
              r="9"
              fill="var(--color-surface-raised)"
              stroke="var(--color-primary)"
              strokeOpacity="0.35"
              strokeWidth="1.5"
            />
            <circle
              cx={cx}
              cy={98}
              r="4"
              fill="var(--color-primary)"
              className="analyze-anim-dot"
              style={delay(0.42 + index * 0.12)}
            />
            <rect
              x={cx - 14}
              y="114"
              width="28"
              height="3"
              rx="1.5"
              fill="var(--color-primary)"
              fillOpacity="0.2"
            />
          </g>
        ))}

        {/* 上方網址列外框 */}
        <rect
          x="20"
          y="12"
          width="240"
          height="40"
          rx="10"
          fill="var(--color-surface-sunken)"
          stroke="var(--color-primary)"
          strokeOpacity="0.22"
          strokeWidth="1.25"
        />

        {/* 網址列內部：協定／網域／路徑三個幾何段落 + 掃描光束 */}
        <g clipPath={`url(#${clipId})`}>
          <rect
            x="34"
            y="28"
            width="32"
            height="8"
            rx="4"
            fill="var(--color-primary)"
            fillOpacity="0.6"
            className="analyze-anim-segment opacity-65"
            style={delay(0.08)}
          />
          <circle cx="75" cy="32" r="2" fill="var(--color-primary)" fillOpacity="0.25" />
          <rect
            x="84"
            y="28"
            width="92"
            height="8"
            rx="4"
            fill="var(--color-navy)"
            fillOpacity="0.55"
            className="analyze-anim-segment opacity-65"
            style={delay(0.28)}
          />
          <circle cx="185" cy="32" r="2" fill="var(--color-primary)" fillOpacity="0.25" />
          <rect
            x="194"
            y="28"
            width="52"
            height="8"
            rx="4"
            fill="var(--color-primary)"
            fillOpacity="0.5"
            className="analyze-anim-segment opacity-65"
            style={delay(0.52)}
          />

          {/* 由左往右掃過網址列的光束 */}
          <g className="analyze-anim-beam opacity-0">
            <rect x="-36" y="12" width="56" height="40" fill={`url(#${beamGradId})`} />
            <line x1="20" y1="12" x2="20" y2="52" stroke="var(--color-primary)" strokeWidth="2" />
          </g>
        </g>

        {/* 檢視鏡片：呼應首頁放大鏡視覺，滑過網址並在網域處短暫停頓 */}
        <g className="analyze-anim-lens">
          <circle
            cx="140"
            cy="32"
            r="14"
            fill="var(--color-surface-raised)"
            fillOpacity="0.88"
            stroke="var(--color-navy)"
            strokeWidth="2"
          />
          <path
            d="M140 23v3M140 38v3M131 32h3M146 32h3"
            stroke="var(--color-primary)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="150"
            y1="42"
            x2="157"
            y2="49"
            stroke="var(--color-navy)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      </svg>

      <p className="mt-5 text-lg font-bold text-text-primary">正在分析網址…</p>
      <p className="mt-2 max-w-full rounded-lg border border-text-primary/10 bg-surface-sunken px-3.5 py-1.5 font-mono text-sm break-all text-text-primary">
        {defangedUrl}
      </p>
      <p className="mt-2 text-sm text-text-secondary">正在比對惡意網址清單並檢查網址警訊</p>
    </section>
  );
}
