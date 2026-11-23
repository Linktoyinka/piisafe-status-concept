"use client";

import { useEffect, useState } from "react";
import { utcDateTime, utcStamp } from "@/lib/format";

const LOCAL = typeof Intl !== "undefined"
  ? {
      full: { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const,
      time: { hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const,
    }
  : null;

/**
 * Renders UTC on the server (and with JS off), then switches to the viewer's
 * time zone. The UTC value stays available on hover through the title.
 */
export function LocalTime({ iso, mode = "full", className }: { iso: string; mode?: "full" | "time"; className?: string }) {
  const [text, setText] = useState(() => (mode === "time" ? utcStamp(iso).slice(11) : utcDateTime(iso)));
  useEffect(() => {
    if (!LOCAL) return;
    setText(new Intl.DateTimeFormat(undefined, LOCAL[mode]).format(new Date(iso)));
  }, [iso, mode]);
  return (
    <time dateTime={iso} title={utcStamp(iso)} className={className}>
      {text}
    </time>
  );
}
