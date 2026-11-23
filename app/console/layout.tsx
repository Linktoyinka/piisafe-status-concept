import { ConsoleShell, SignInScreen } from "@/components/console/Shell";
import { getConsole, getStoreKind } from "@/lib/server/console-data";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Status console", template: "%s | PIIsafe status console" },
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getConsole();
  if (!ctx) return <SignInScreen storeKind={await getStoreKind()} />;
  const pending = ctx.state.drafts.filter((d) => d.state === "submitted").length;
  return (
    <ConsoleShell role={ctx.session.role} expiresAt={ctx.expiresAt} pending={pending} now={ctx.now} storeKind={ctx.storeKind}>
      {children}
    </ConsoleShell>
  );
}
