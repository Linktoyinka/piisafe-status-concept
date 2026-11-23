import Link from "next/link";
import { DraftTable, Empty, IncidentTable, MaintenanceTable, PageHead, SectionHead, StatusMatrix } from "@/components/console/views";
import { StatusIcon } from "@/components/StatusMark";
import { getConsole } from "@/lib/server/console-data";
import { isActive, isUpcomingMaintenance } from "@/lib/status";
import { buildView } from "@/lib/view";

export const metadata = { title: "Overview" };

export default async function ConsoleHome() {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { state, now, incidents, session } = ctx;
  const overall = buildView("all", incidents, now, state.published.overrides).overall;
  const open = incidents.filter((i) => i.impact !== "maintenance" && isActive(i, now));
  const maint = incidents.filter((i) => i.impact === "maintenance" && (isActive(i, now) || isUpcomingMaintenance(i, now)));
  const awaiting = state.drafts.filter((d) => d.state === "submitted");
  const mine = state.drafts.filter((d) => d.state === "draft" || d.state === "returned");
  const editor = session.role === "editor";

  return (
    <>
      <PageHead
        title="Overview"
        actions={
          editor ? (
            <>
              <Link href="/console/incidents/new" prefetch={false} className="btn btn-sm">
                New incident
              </Link>
              <Link href="/console/status" prefetch={false} className="btn-outline btn-sm">
                Change status
              </Link>
              <Link href="/console/maintenance/new" prefetch={false} className="btn-outline btn-sm">
                Schedule maintenance
              </Link>
            </>
          ) : (
            <Link href="/console/approvals" prefetch={false} className="btn btn-sm">
              Review approvals{awaiting.length ? ` (${awaiting.length})` : ""}
            </Link>
          )
        }
      >
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Your sandbox&apos;s public page reads</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <StatusIcon status={overall.status} />
            {overall.headline}
          </span>
          <Link href="/console/preview" prefetch={false} className="text-sm text-ink underline underline-offset-2">
            Preview
          </Link>
        </p>
      </PageHead>

      <section aria-labelledby="matrix" className="mt-8">
        <SectionHead id="matrix" title="Components by region">
          {editor ? "Select a component to change its status." : "Live in this sandbox."}
        </SectionHead>
        <div className="mt-3">
          <StatusMatrix incidents={incidents} overrides={state.published.overrides} asOf={now} linkComponents={editor} />
        </div>
      </section>

      <div className="mt-12 grid gap-12 2xl:grid-cols-2">
        <section aria-labelledby="awaiting">
          <SectionHead id="awaiting" title="Awaiting approval">
            {awaiting.length} {awaiting.length === 1 ? "draft" : "drafts"}
          </SectionHead>
          <div className="mt-2">
            {awaiting.length ? (
              <DraftTable drafts={awaiting} incidents={incidents} caption="Drafts awaiting approval" />
            ) : (
              <Empty>Nothing waiting. Editors submit drafts here.</Empty>
            )}
          </div>
          {mine.length > 0 && (
            <>
              <h3 className="mt-8 text-[15px] font-medium text-ink">Drafts and sent back</h3>
              <div className="mt-2">
                <DraftTable drafts={mine} incidents={incidents} caption="Drafts not yet submitted" showReturned />
              </div>
            </>
          )}
        </section>

        <div className="grid gap-12">
          <section aria-labelledby="open">
            <SectionHead id="open" title="Open incidents">
              {open.length}
            </SectionHead>
            <div className="mt-2">
              {open.length ? <IncidentTable incidents={open} asOf={now} caption="Open incidents" /> : <Empty>No open incidents.</Empty>}
            </div>
          </section>
          <section aria-labelledby="maint">
            <SectionHead id="maint" title="Scheduled maintenance">
              {maint.length}
            </SectionHead>
            <div className="mt-2">
              {maint.length ? (
                <MaintenanceTable items={maint} asOf={now} caption="Scheduled and in-progress maintenance" />
              ) : (
                <Empty>Nothing scheduled.</Empty>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
