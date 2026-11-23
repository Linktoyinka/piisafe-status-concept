import { AuditLog } from "@/components/console/AuditLog";
import { PageHead } from "@/components/console/views";
import { ACTION_LABEL, verifyChain } from "@/lib/console/audit";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Audit log" };

const ACTORS = new Set(["editor", "approver", "system"]);

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const q = await searchParams;
  const log = [...ctx.state.audit];
  const check = verifyChain(log);
  const initial = {
    actor: q.actor && ACTORS.has(q.actor) ? q.actor : "",
    action: q.action && q.action in ACTION_LABEL ? q.action : "",
    q: (q.q ?? "").slice(0, 100),
  };

  return (
    <>
      <PageHead
        title="Audit log"
        actions={
          <a href="/api/console/audit" className="btn-outline btn-sm" download>
            Export JSON
          </a>
        }
      >
        <p>
          Every draft, submission, approval, publish and status change, with who did it and what it changed. Entries can be added, never
          edited or removed.
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
          {check.ok ? (
            <>
              <svg
                className="s-operational"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="m8.5 12.5 2.5 2.5 4.5-5" />
              </svg>
              <span className="text-ink">Hash chain verified</span>
              <span className="text-muted">
                {check.count} entries, each signed with the SHA-256 of the one before. Head{" "}
                <span className="font-mono">{check.head.slice(0, 16)}</span>
              </span>
            </>
          ) : (
            <span className="s-major">
              Hash chain broken at entry {check.brokenAt} of {check.count}.
            </span>
          )}
        </p>
      </PageHead>
      <AuditLog entries={log} initial={initial} />
    </>
  );
}
