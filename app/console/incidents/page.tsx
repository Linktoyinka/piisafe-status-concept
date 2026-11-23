import Link from "next/link";
import { DraftTable, Empty, IncidentTable, PageHead, SectionHead } from "@/components/console/views";
import { isClosed } from "@/lib/console/workflow";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Incidents" };

export default async function IncidentsPage() {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { incidents, now, state, session } = ctx;
  const list = incidents.filter((i) => i.impact !== "maintenance");
  const open = list.filter((i) => !isClosed(i, now));
  const closed = list.filter((i) => isClosed(i, now));
  const drafts = state.drafts.filter((d) => d.state !== "published" && ["incident", "update", "report", "status"].includes(d.payload.kind));

  return (
    <>
      <PageHead
        title="Incidents"
        actions={
          session.role === "editor" && (
            <>
              <Link href="/console/incidents/new" prefetch={false} className="btn btn-sm">
                New incident
              </Link>
              <Link href="/console/status" prefetch={false} className="btn-outline btn-sm">
                Change status
              </Link>
            </>
          )
        }
      >
        Open an incident to post the next update, or a post-incident report once it is resolved.
      </PageHead>
      <section aria-labelledby="open" className="mt-8">
        <SectionHead id="open" title="Open" />
        <div className="mt-2">
          {open.length ? <IncidentTable incidents={open} asOf={now} caption="Open incidents" /> : <Empty>No open incidents.</Empty>}
        </div>
      </section>
      <section aria-labelledby="drafts" className="mt-12">
        <SectionHead id="drafts" title="Drafts" />
        <div className="mt-2">
          {drafts.length ? (
            <DraftTable drafts={drafts} incidents={incidents} caption="Incident drafts" showReturned />
          ) : (
            <Empty>No drafts.</Empty>
          )}
        </div>
      </section>
      <section aria-labelledby="resolved" className="mt-12">
        <SectionHead id="resolved" title="Resolved, last 90 days">
          {closed.length}
        </SectionHead>
        <div className="mt-2">
          <IncidentTable incidents={closed} asOf={now} caption="Resolved incidents" />
        </div>
      </section>
    </>
  );
}
