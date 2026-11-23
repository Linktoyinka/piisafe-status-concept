import type { LatencySeries } from "@/data/latency";
import { regionLabel } from "@/data/regions";

function niceMax(v: number): number {
  const steps = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 100) * 100;
}

function path(values: number[], w: number, h: number, max: number): string {
  const dx = w / (values.length - 1);
  return values.map((v, i) => `${i ? "L" : "M"}${Math.round(i * dx)} ${Math.round(h - (v / max) * h)}`).join("");
}

/**
 * Plain inline SVG: two lines and two gridlines, no chart library.
 * p95 is the dark line, p50 the lighter one, in piisafe.io's monochrome.
 */
export function LatencyChart({ series, height = 120 }: { series: LatencySeries; height?: number }) {
  const W = 600;
  const H = 100;
  const max = niceMax(Math.max(...series.p95) * 1.1);
  const last50 = series.p50[series.p50.length - 1];
  const last95 = series.p95[series.p95.length - 1];
  const min95 = Math.min(...series.p95);
  const max95 = Math.max(...series.p95);
  const op = series.op === "tokenize" ? "Tokenize" : "Detokenize";
  const label = `${op} latency in ${regionLabel(series.region)} over the last 24 hours. Now: p50 ${last50} ms, p95 ${last95} ms. p95 ranged from ${min95} to ${max95} ms.`;

  return (
    <figure className="m-0 min-w-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium text-ink">{op}</span>
        <span className="font-mono text-xs text-body">
          p50 {last50} ms <span className="text-faint">/</span> p95 {last95} ms
        </span>
      </figcaption>
      <div className="relative mt-4 pr-11" style={{ height }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={label}
          className="block h-full w-full overflow-visible"
        >
          <line x1="0" x2={W} y1={0} y2={0} stroke="var(--chart-grid)" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--chart-grid)" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={W} y1={H} y2={H} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          <path
            d={path(series.p50, W, H, max)}
            fill="none"
            stroke="var(--chart-p50)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          <path
            d={path(series.p95, W, H, max)}
            fill="none"
            stroke="var(--chart-p95)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </svg>
        <span aria-hidden="true" className="absolute right-0 top-0 -translate-y-1/2 font-mono text-[10px] leading-none text-muted">
          {max} ms
        </span>
        <span aria-hidden="true" className="absolute right-0 top-1/2 -translate-y-1/2 font-mono text-[10px] leading-none text-muted">
          {max / 2}
        </span>
        <span aria-hidden="true" className="absolute bottom-0 right-0 translate-y-1/2 font-mono text-[10px] leading-none text-muted">
          0
        </span>
      </div>
      <div className="mt-1.5 flex justify-between pr-11 text-[11px] text-muted" aria-hidden="true">
        <span>24 h ago</span>
        <span>12 h ago</span>
        <span>Now</span>
      </div>
    </figure>
  );
}
