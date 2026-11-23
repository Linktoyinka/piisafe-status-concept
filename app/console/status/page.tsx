import { StatusForm } from "@/components/console/forms";
import { PageHead } from "@/components/console/views";
import { componentById } from "@/data/components";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Change component status" };

export default async function StatusPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const q = await searchParams;
  const draft = q.draft ? ctx.state.drafts.find((d) => d.id === q.draft && d.payload.kind === "status") : undefined;
  const prefill = q.component && componentById(q.component) ? q.component : undefined;
  return (
    <>
      <PageHead title={draft ? `Edit ${draft.id}` : "Change component status"}>
        Set a status by hand, for example while an incident is still being written. It goes to an Approver before customers see it.
      </PageHead>
      <StatusForm published={ctx.state.published} now={ctx.now} role={ctx.session.role} draft={draft} prefill={prefill} />
    </>
  );
}
