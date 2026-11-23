"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Tip = {
  date: string;
  status: string;
  label: string;
  uptime: string;
  incidents: { id: string; title: string }[];
  x: number;
  y: number;
  below: boolean;
};

const LABEL: Record<string, [string, string]> = {
  o: ["operational", "Operational"],
  m: ["maintenance", "Under maintenance"],
  d: ["degraded", "Degraded performance"],
  p: ["partial", "Partial outage"],
  x: ["major", "Major outage"],
};

const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
const DAY_MS = 86_400_000;

type Extra = Record<string, [string, string[]]>;
const extras = new WeakMap<HTMLElement, Extra>();

function visibleDays(): number {
  return window.matchMedia("(max-width: 639px)").matches ? 30 : 90;
}

/**
 * One shared tooltip for every uptime bar, wired with event delegation so
 * the bars stay plain server-rendered HTML (one element each).
 * Mouse: hover. Touch: tap. Keyboard: focus a bar, then Left/Right/Home/End;
 * Enter opens that day's incident; Escape closes.
 */
export function BarTooltips({ titles }: { titles: Record<string, string> }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [live, setLive] = useState("");
  const tipRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    let active: { bar: HTMLElement; idx: number } | null = null;
    let hideTimer: number | undefined;

    const dayAt = (bar: HTMLElement, idx: number) => {
      const statuses = bar.dataset.s ?? "";
      const offset = statuses.length - visibleDays();
      const i = offset + idx;
      let extra = extras.get(bar);
      if (!extra) {
        extra = JSON.parse(bar.dataset.x || "{}") as Extra;
        extras.set(bar, extra);
      }
      const [uptime, ids] = extra[i] ?? ["100%", []];
      const date = new Date(Date.parse(bar.dataset.start + "T00:00:00Z") + i * DAY_MS);
      return { code: statuses[i] ?? "o", uptime, ids, date: DAY.format(date) };
    };

    const show = (bar: HTMLElement, idx: number, announce: boolean) => {
      window.clearTimeout(hideTimer);
      const n = visibleDays();
      idx = Math.max(0, Math.min(n - 1, idx));
      if (active && active.bar !== bar) {
        active.bar.classList.remove("is-active");
        (active.bar.querySelector(".ubar-mark") as HTMLElement).hidden = true;
      }
      active = { bar, idx };
      bar.classList.add("is-active");
      const mark = bar.querySelector(".ubar-mark") as HTMLElement;
      mark.hidden = false;
      mark.style.left = `${(idx * 100) / n}%`;

      const d = dayAt(bar, idx);
      const r = bar.getBoundingClientRect();
      const below = r.top < 160;
      const [status, label] = LABEL[d.code];
      const next: Tip = {
        date: d.date,
        status,
        label,
        uptime: d.uptime,
        incidents: d.ids.map((id) => ({ id, title: titles[id] ?? id })),
        x: r.left + ((idx + 0.5) * r.width) / n + window.scrollX,
        y: (below ? r.bottom + 10 : r.top - 10) + window.scrollY,
        below,
      };
      setTip(next);
      if (announce) {
        const inc = next.incidents.map((i) => i.title).join("; ");
        setLive(`${d.date}. ${label}. ${d.uptime} uptime.${inc ? ` ${inc}. Press Enter to open.` : ""}`);
      }
    };

    const hide = () => {
      window.clearTimeout(hideTimer);
      if (active) {
        active.bar.classList.remove("is-active");
        (active.bar.querySelector(".ubar-mark") as HTMLElement).hidden = true;
      }
      active = null;
      setTip(null);
    };
    const hideSoon = () => {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hide, 200);
    };

    const idxFromPointer = (bar: HTMLElement, clientX: number) => {
      const r = bar.getBoundingClientRect();
      return Math.floor(((clientX - r.left) / r.width) * visibleDays());
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const t = e.target as Element;
      const bar = t.closest?.<HTMLElement>("[data-ubar]");
      if (bar) {
        const idx = idxFromPointer(bar, e.clientX);
        if (!active || active.bar !== bar || active.idx !== idx) show(bar, idx, false);
        return;
      }
      if (t.closest?.(".utip")) {
        window.clearTimeout(hideTimer);
        return;
      }
      if (active && document.activeElement !== active.bar) hideSoon();
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element;
      const bar = t.closest?.<HTMLElement>("[data-ubar]");
      if (bar) {
        show(bar, idxFromPointer(bar, e.clientX), false);
        return;
      }
      if (!t.closest?.(".utip")) hide();
    };
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (t.matches?.("[data-ubar]") && (!active || active.bar !== t)) show(t, visibleDays() - 1, true);
    };
    const onFocusOut = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (!t.matches?.("[data-ubar]")) return;
      const to = e.relatedTarget as HTMLElement | null;
      if (to?.closest?.(".utip")) return;
      hide();
    };
    const onKey = (e: KeyboardEvent) => {
      const bar = e.target as HTMLElement;
      if (!bar.matches?.("[data-ubar]")) return;
      const n = visibleDays();
      let i = active && active.bar === bar ? active.idx : n - 1;
      switch (e.key) {
        case "ArrowLeft":
          i -= 1;
          break;
        case "ArrowRight":
          i += 1;
          break;
        case "Home":
          i = 0;
          break;
        case "End":
          i = n - 1;
          break;
        case "Enter": {
          const id = active ? dayAt(active.bar, active.idx).ids[0] : undefined;
          if (id) {
            e.preventDefault();
            router.push(`/incidents/${id}`);
          }
          return;
        }
        case "Escape":
          hide();
          return;
        default:
          return;
      }
      e.preventDefault();
      show(bar, i, true);
    };
    const onResize = () => hide();

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("click", onClick);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("click", onClick);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(hideTimer);
    };
  }, [titles, router]);

  // Keep the tooltip inside the viewport horizontally.
  useEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const w = el.offsetWidth;
    const min = window.scrollX + 12;
    const max = window.scrollX + document.documentElement.clientWidth - w - 12;
    el.style.left = `${Math.min(max, Math.max(min, tip.x - w / 2))}px`;
    el.style.top = `${tip.below ? tip.y : tip.y - el.offsetHeight}px`;
  }, [tip]);

  return (
    <>
      <div ref={tipRef} className="utip" role="tooltip" hidden={!tip} style={{ left: 0, top: 0 }}>
        {tip && (
          <>
            <div className="font-medium text-ink">{tip.date}</div>
            <div className={`mt-0.5 s-${tip.status}`}>{tip.label}</div>
            <div className="mt-0.5">{tip.uptime} uptime</div>
            {tip.incidents.length > 0 && (
              <ul className="mt-2 border-t border-border-soft pt-2">
                {tip.incidents.map((i) => (
                  <li key={i.id}>
                    <a href={`/incidents/${i.id}`} className="font-medium text-ink underline underline-offset-2">
                      {i.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <div className="sr-only" aria-live="polite">
        {live}
      </div>
    </>
  );
}
