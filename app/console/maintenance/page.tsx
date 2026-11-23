import Link from "next/link";
import { DraftTable, Empty, MaintenanceTable, PageHead, SectionHead } from "@/components/console/views";
import { isClosed } from "@/lib/console/workflow";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Maintenance" };

export default async function MaintenancePage() {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { incidents, now, state, session } = ctx;
  const all = incidents.filter((i) => i.impact === "maintenance");
  const upcoming = all.filter((i) => !isClosed(i, now));
  const done = all.filter((i) => isClosed(i, now));
  const drafts = state.drafts.filter((d) => d.state !== "published" && d.payload.kind === "maintenance");
  return (
    <>
      <PageHead
        title="Maintenance"
        actions={
          session.role === "editor" && (
            <Link href="/console/maintenance/new" prefetch={false} className="btn btn-sm">
              Schedule maintenance
            </Link>
          )
        }
      >
        Planned work shows on the public page before it starts, with times in each customer&apos;s own zone.
      </PageHead>
      <section aria-labelledby="up" className="mt-8">
        <SectionHead id="up" title="Scheduled and in progress" />
        <div className="mt-2">
          {upcoming.length ? (
            <MaintenanceTable items={upcoming} asOf={now} caption="Scheduled maintenance" />
          ) : (
            <Empty>Nothing scheduled.</Empty>
          )}
        </div>
      </section>
      <section aria-labelledby="drafts" className="mt-12">
        <SectionHead id="drafts" title="Drafts" />
        <div className="mt-2">
          {drafts.length ? (
            <DraftTable drafts={drafts} incidents={incidents} caption="Maintenance drafts" showReturned />
          ) : (
            <Empty>No drafts.</Empty>
          )}
        </div>
      </section>
      <section aria-labelledby="done" className="mt-12">
        <SectionHead id="done" title="Completed" />
        <div className="mt-2">
          {done.length ? (
            <MaintenanceTable items={done} asOf={now} caption="Completed maintenance" />
          ) : (
            <Empty>None in the last 90 days.</Empty>
          )}
        </div>
      </section>
    </>
  );
}
