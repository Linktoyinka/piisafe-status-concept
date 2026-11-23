import Link from "next/link";
import { MAIN_SITE } from "@/lib/site";

const NAV = [
  { href: `${MAIN_SITE}/features`, label: "Features" },
  { href: `${MAIN_SITE}/trust`, label: "Trust & security" },
  { href: `${MAIN_SITE}/faq`, label: "FAQ" },
  { href: `${MAIN_SITE}/contact-us`, label: "Contact" },
];

export function Logo() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/piisafe-logo.svg" alt="" aria-hidden="true" width={115} height={28} className="logo-img h-7 w-auto" />
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-black/[0.08] bg-card">
      <div className="mx-auto flex h-16 max-w-[72rem] items-center justify-between gap-6 px-5">
        <Link prefetch={false} href="/" aria-label="PIIsafe status home" className="flex items-center gap-3">
          <Logo />
          <span aria-hidden="true" className="h-5 w-px bg-border" />
          <span aria-hidden="true" className="text-[15px] font-medium text-ink">
            Status
          </span>
        </Link>
        <div className="flex flex-1 items-center justify-end gap-2 md:gap-8">
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
            {NAV.map((n) => (
              <a key={n.label} href={n.href} className="text-sm text-muted hover:text-ink">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-2.5 md:flex">
            <a
              href={`${MAIN_SITE}/login`}
              className="inline-flex items-center border border-[#d6d6d6] px-5 py-2.5 text-sm font-medium text-ink hover:bg-hover"
            >
              Log in
            </a>
            <a
              href={`${MAIN_SITE}/register`}
              className="inline-flex items-center bg-[var(--btn)] px-5 py-2.5 text-sm font-medium text-[var(--btn-fg)] hover:bg-[var(--btn-hover)]"
            >
              Get started
            </a>
          </div>
          <details className="relative md:hidden">
            <summary
              aria-label="Menu"
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full ring-1 ring-border hover:bg-hover [&::-webkit-details-marker]:hidden"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 5h16M4 12h16M4 19h16" />
              </svg>
            </summary>
            <div className="absolute right-0 top-12 w-60 border border-border bg-card p-2 shadow-[0_8px_30px_#00000014]">
              <nav aria-label="Mobile">
                {NAV.map((n) => (
                  <a key={n.label} href={n.href} className="flex min-h-11 items-center px-3 text-[15px] text-ink hover:bg-hover">
                    {n.label}
                  </a>
                ))}
              </nav>
              <div className="mt-2 grid gap-2 border-t border-border-soft pt-2">
                <a
                  href={`${MAIN_SITE}/login`}
                  className="flex min-h-11 items-center justify-center border border-border text-sm font-medium text-ink"
                >
                  Log in
                </a>
                <a href={`${MAIN_SITE}/register`} className="btn text-sm">
                  Get started
                </a>
              </div>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
