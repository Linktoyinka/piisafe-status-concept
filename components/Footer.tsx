import Link from "next/link";
import { MAIN_SITE } from "@/lib/site";
import { Logo } from "./Header";

const link = "mb-2 block text-sm text-muted hover:text-ink";

export function Footer() {
  return (
    <footer className="border-t border-border-soft bg-card pb-12 pt-14">
      <div className="container-ms">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="max-w-xs">
            <a href={MAIN_SITE} aria-label="PIIsafe by Orthoplex" className="inline-flex items-center">
              <Logo />
            </a>
            <p className="mt-4 text-sm text-muted">Tokenize PII, PHI, and payment data. Store ciphertext. Log every access.</p>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-ink">Product</h2>
            <a className={link} href={`${MAIN_SITE}/features`}>
              Features
            </a>
            <a className={link} href={`${MAIN_SITE}/#integrations`}>
              Integrations
            </a>
            <a className={link} href={`${MAIN_SITE}/trust`}>
              Trust &amp; security
            </a>
            <a className={link} href={`${MAIN_SITE}/faq`}>
              FAQ
            </a>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-ink">Company</h2>
            <a className={link} href={`${MAIN_SITE}/contact-us`}>
              Contact
            </a>
            <a className={link} href={`${MAIN_SITE}/privacy`}>
              Privacy policy
            </a>
            <a className={link} href={`${MAIN_SITE}/terms`}>
              Terms of service
            </a>
            <a className={link} href={`${MAIN_SITE}/cookie-policy`}>
              Cookie policy
            </a>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-ink">Get in touch</h2>
            <a className={link} href="mailto:support@piisafe.io">
              support@piisafe.io
            </a>
            <a className={link} href="mailto:security@piisafe.io">
              security@piisafe.io
            </a>
            <Link prefetch={false} className={link} href="/">
              Status page
            </Link>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t border-border-soft pt-6 text-xs text-muted md:flex-row md:items-center md:justify-between">
          <span>&copy; 2026 PIIsafe by Orthoplex. All rights reserved.</span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a className="hover:text-ink" href={`${MAIN_SITE}/privacy`}>
              Privacy
            </a>
            <a className="hover:text-ink" href={`${MAIN_SITE}/terms`}>
              Terms
            </a>
            <a className="hover:text-ink" href={`${MAIN_SITE}/cookie-policy`}>
              Cookies
            </a>
          </span>
        </div>
        <p className="mt-4 text-xs text-muted">Concept by Abdullahi Afolabi. Sample data. Not affiliated with Orthoplex or PIIsafe.</p>
      </div>
    </footer>
  );
}
