import { DraftTable, Empty, PageHead, SectionHead } from "@/components/console/views";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { state, incidents, session } = ctx;
  const waiting = state.drafts.filter((d) => d.state === "submitted");
  const returned = state.drafts.filter((d) => d.state === "returned");
  const published = state.drafts
    .filter((d) => d.state === "published")
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return (
    <>
      <PageHead title="Approvals">
        {session.role === "approver"
          ? "Nothing reaches the public page until you publish it. Open a draft to see exactly what will change."
          : "Drafts you submit wait here for an Approver. Switch role in the header to review them yourself."}
      </PageHead>
      <section aria-labelledby="waiting" className="mt-8">
        <SectionHead id="waiting" title="Awaiting approval">
          {waiting.length}
        </SectionHead>
        <div className="mt-2">
          {waiting.length ? (
            <DraftTable drafts={waiting} incidents={incidents} caption="Awaiting approval" />
          ) : (
            <Empty>Nothing waiting.</Empty>
          )}
        </div>
      </section>
      <section aria-labelledby="returned" className="mt-12">
        <SectionHead id="returned" title="Sent back" />
        <div className="mt-2">
          {returned.length ? (
            <DraftTable drafts={returned} incidents={incidents} caption="Sent back to the editor" showReturned />
          ) : (
            <Empty>None.</Empty>
          )}
        </div>
      </section>
      <section aria-labelledby="pub" className="mt-12">
        <SectionHead id="pub" title="Published in this sandbox" />
        <div className="mt-2">
          {published.length ? (
            <DraftTable drafts={published} incidents={incidents} caption="Published drafts" />
          ) : (
            <Empty>Nothing published yet.</Empty>
          )}
        </div>
      </section>
    </>
  );
}
