import { STATUS_CODE, barGradient } from "@/lib/bar";
import { formatUptime } from "@/lib/status";
import type { DayRecord } from "@/lib/types";
import type { CSSProperties } from "react";

/**
 * Server-rendered bar. BarTooltips adds hover, tap and arrow-key reading.
 * The bar is one tab stop, so twelve bars cost twelve tab presses.
 */
export function UptimeBar({ name, days, uptime }: { name: string; days: DayRecord[]; uptime: number }) {
  const bad = days.filter((d) => d.status !== "operational").length;
  const summary =
    `${name}: ${formatUptime(uptime)} uptime over the last 90 days` +
    (bad ? `, ${bad} ${bad === 1 ? "day" : "days"} with incidents or maintenance` : ", no incidents") +
    ". Use the arrow keys to read each day.";
  // Only days that are not a clean 100% need detail.
  const extra: Record<number, [string, string[]]> = {};
  days.forEach((d, i) => {
    if (d.status !== "operational" || d.uptime < 1) extra[i] = [formatUptime(d.uptime), d.incidentIds];
  });
  const style = {
    "--g90": barGradient(days),
    "--g30": barGradient(days.slice(-30)),
  } as CSSProperties;
  return (
    <div>
      <div
        className="ubar"
        data-ubar=""
        data-start={days[0]?.date ?? ""}
        data-s={days.map((d) => STATUS_CODE[d.status]).join("")}
        data-x={JSON.stringify(extra)}
        // One tab stop per bar; arrow keys then read each day (see BarTooltips).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={summary}
      >
        <div className="ubar-fill" style={style} />
        <div className="ubar-mark" hidden />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
        <span>
          <span className="range-30">30 days ago</span>
          <span className="range-90">90 days ago</span>
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-border-soft" />
        <span className="text-body">{formatUptime(uptime)} uptime, 90 days</span>
        <span aria-hidden="true" className="h-px flex-1 bg-border-soft" />
        <span>Today</span>
      </div>
    </div>
  );
}
