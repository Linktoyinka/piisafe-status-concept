import Link from "next/link";
import { Logo } from "@/components/Header";
import { hoursLeft } from "@/lib/console/format";
import type { Role } from "@/lib/console/types";
import { ROLE_LABEL } from "@/lib/console/workflow";
import type { StoreKind } from "@/lib/server/store/types";
import { ConsoleNav, NextField, ResetSandbox, RoleSwitch } from "./client";

/** Shown when MongoDB is asleep and the console runs on the in-memory store. */
export const DATA_MODE_NOTE = "Demo data mode: the database is asleep, so changes last for this session only.";

const CREDIT = "Concept by Abdullahi Afolabi. Sample data. Not affiliated with Orthoplex or PIIsafe.";

function Brand() {
  return (
    <Link href="/console" prefetch={false} aria-label="PIIsafe status console home" className="flex items-center gap-3">
      <Logo />
      <span aria-hidden="true" className="h-5 w-px bg-border" />
      <span aria-hidden="true" className="text-[15px] font-medium text-ink">
        Status console
      </span>
    </Link>
  );
}

export function ConsoleShell({
  role,
  expiresAt,
  pending,
  now,
  storeKind,
  children,
}: {
  role: Role;
  expiresAt: Date;
  pending: number;
  now: string;
  storeKind: StoreKind;
  children: React.ReactNode;
}) {
  const left = hoursLeft(expiresAt);
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-black/[0.08] bg-card">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 md:px-6">
          <Brand />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-[13px] text-muted">
              {storeKind === "memory"
                ? DATA_MODE_NOTE
                : `Demo sandbox, private to you, expires in ${left} ${left === 1 ? "hour" : "hours"}`}
            </p>
            <p className="text-sm text-ink">
              <span className="text-muted">Signed in as </span>
              <span className="font-medium">{ROLE_LABEL[role]}</span>
            </p>
            <RoleSwitch role={role} />
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="border-b border-border-soft bg-card px-3 py-2 lg:sticky lg:top-[57px] lg:h-[calc(100dvh-57px)] lg:w-60 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-0 lg:py-5">
          <ConsoleNav pending={pending} />
          <div className="mt-2 hidden border-t border-border-soft px-3 pt-4 text-[13px] leading-relaxed text-muted lg:block">
            <p>
              Demo clock <span className="font-mono text-body">{now.slice(11, 16)} UTC</span>, {now.slice(0, 10)}
            </p>
            <p className="mt-2">Changes here never reach the public status site.</p>
            <div className="mt-2 -ml-1">
              <ResetSandbox />
            </div>
            <form method="post" action="/api/console/sign-out" className="-ml-1">
              <button type="submit" className="btn-quiet text-[13px]">
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <main id="main" className="flex-1 px-4 py-6 md:px-8 md:py-8">
            {children}
          </main>
          <footer className="border-t border-border-soft px-4 py-5 text-xs text-muted md:px-8">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 lg:hidden">
              <ResetSandbox />
              <form method="post" action="/api/console/sign-out">
                <button type="submit" className="btn-quiet text-[13px]">
                  Sign out
                </button>
              </form>
            </div>
            <p className="mt-2 lg:mt-0">{CREDIT}</p>
          </footer>
        </div>
      </div>
    </>
  );
}

export function SignInScreen({ storeKind = "mongo" }: { storeKind?: StoreKind }) {
  return (
    <>
      <header className="border-b border-black/[0.08] bg-card">
        <div className="flex min-h-14 items-center px-4 md:px-6">
          <Brand />
        </div>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-12 md:py-20">
        <div className="w-full max-w-[28rem]">
          <h1 className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink">Sign in to the status console</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-body">
            This is a demo, so there is no password: pick a role. In production this is your company SSO, and the role comes from your
            identity provider&apos;s groups.
          </p>
          <form method="post" action="/api/console/session" className="panel mt-8 p-5 md:p-6">
            <NextField />
            <fieldset>
              <legend className="text-[15px] font-medium text-ink">Role</legend>
              <label className="choice mt-2 border-b border-border-soft pb-4">
                <input type="radio" name="role" value="editor" defaultChecked />
                <span>
                  <span className="block font-medium">Editor</span>
                  <span className="mt-0.5 block text-muted">
                    Writes incidents, updates, status changes and maintenance notices, then submits them. Cannot publish.
                  </span>
                </span>
              </label>
              <label className="choice pt-3">
                <input type="radio" name="role" value="approver" />
                <span>
                  <span className="block font-medium">Approver</span>
                  <span className="mt-0.5 block text-muted">
                    Reviews what will change on the public page, then publishes or sends it back. Cannot write drafts.
                  </span>
                </span>
              </label>
            </fieldset>
            <button type="submit" className="btn mt-6 w-full">
              Continue
            </button>
          </form>
          <p className="mt-5 text-sm leading-relaxed text-muted">
            Signing in creates a private sandbox seeded with sample data. You can switch roles at any time and keep the same sandbox. It is
            deleted 24 hours after it was created.
          </p>
          {storeKind === "memory" && <p className="mt-3 text-sm leading-relaxed text-muted">{DATA_MODE_NOTE}</p>}
        </div>
      </main>
      <footer className="border-t border-border-soft px-4 py-5 text-xs text-muted md:px-6">{CREDIT}</footer>
    </>
  );
}
