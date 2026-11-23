import Link from "next/link";
import { Overview, type OverviewSource } from "@/components/Overview";
import type { ConsoleContext } from "@/lib/server/console-data";
import type { View } from "@/lib/types";

export const PREVIEW_BASE = "/console/preview";

/** A thin frame that says plainly whose page this is. */
export function PreviewFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-col gap-2 border-b border-border-soft pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[30px]">Public page preview</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-body">
            The public status page rendered from your sandbox, with everything you have published. Only you can see it; the real status site
            is unchanged.
          </p>
        </div>
        <p className="flex flex-wrap gap-x-5 text-sm">
          <a href={`${PREVIEW_BASE}/status.json`} className="btn-quiet">
            status.json
          </a>
          <Link href="/" prefetch={false} className="btn-quiet">
            Real public page
          </Link>
        </p>
      </div>
      <div className="preview-frame mt-6">{children}</div>
    </>
  );
}

export function PreviewOverview({ ctx, view }: { ctx: ConsoleContext; view: View }) {
  const source: OverviewSource = {
    incidents: ctx.incidents,
    asOf: ctx.now,
    overrides: ctx.state.published.overrides,
    titles: Object.fromEntries(ctx.incidents.map((i) => [i.id, i.title])),
    base: PREVIEW_BASE,
  };
  return (
    <PreviewFrame>
      <Overview view={view} source={source} />
    </PreviewFrame>
  );
}
