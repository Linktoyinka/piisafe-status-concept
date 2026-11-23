import { IncidentForm } from "@/components/console/forms";
import { PageHead } from "@/components/console/views";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "New incident" };

export default async function NewIncidentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const q = await searchParams;
  const draft = q.draft ? ctx.state.drafts.find((d) => d.id === q.draft && d.payload.kind === "incident") : undefined;
  return (
    <>
      <PageHead title={draft ? `Edit ${draft.id}` : "New incident"}>
        Opens at the time it is published, not when you save. An Approver reviews it first.
      </PageHead>
      <IncidentForm published={ctx.state.published} now={ctx.now} role={ctx.session.role} draft={draft} />
    </>
  );
}
