import { MaintenanceForm } from "@/components/console/forms";
import { PageHead } from "@/components/console/views";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Schedule maintenance" };

export default async function NewMaintenancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const q = await searchParams;
  const draft = q.draft ? ctx.state.drafts.find((d) => d.id === q.draft && d.payload.kind === "maintenance") : undefined;
  return (
    <>
      <PageHead title={draft ? `Edit ${draft.id}` : "Schedule maintenance"}>
        Enter the window in UTC; your own time is shown beside it.
      </PageHead>
      <MaintenanceForm published={ctx.state.published} now={ctx.now} role={ctx.session.role} draft={draft} />
    </>
  );
}
