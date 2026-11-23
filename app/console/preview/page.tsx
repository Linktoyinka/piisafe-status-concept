import { PreviewOverview } from "@/components/console/Preview";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Public page preview" };

export default async function PreviewPage() {
  const ctx = await getConsole();
  if (!ctx) return null;
  return <PreviewOverview ctx={ctx} view="all" />;
}
