# PIIsafe status page (concept)

A public status page for [PIIsafe](https://piisafe.io), the privacy vault by Orthoplex, built as if it shipped with piisafe.io.

PIIsafe's FAQ says "Status page published" and the Features page lists "Status page and incident reports", but the footer on every page still reads "Status page (coming soon)" and `status.piisafe.io` redirects to the homepage. For a product sold to security reviewers on a 99.99% availability target and region-pinned vaults, the status page is one of the first things a buyer checks. This is that page.

**Live demo:** https://piisafe-status-concept.vercel.app

Concept by Abdullahi Afolabi. Sample data. Not affiliated with Orthoplex or PIIsafe. The repository is private; access is shared on request.

## What it does

- **Overview** with one-line overall state ("Degraded performance in APAC") and a region switcher: All, US, EU, UK, Canada, APAC. Each region is its own prerendered page, so the switcher works with JavaScript off.
- **Components grouped the way PIIsafe describes its product**: Capture and tokenization, Detokenization and policy gate, Vaults and keys, Audit and SIEM streaming, Developer surface. Global services (SDKs, dashboard) show in every region.
- **90-day uptime bars** per component with the 90-day uptime figure. Hover, tap or keyboard (focus a bar, then arrow keys, Home, End, Enter) to read a day: date, state, uptime and a link to the incident. Mobile shows the last 30 days.
- **p50 and p95 latency** for tokenize and detokenize per region over 24 hours, as plain inline SVG.
- **Active incident and scheduled maintenance** banners at the top.
- **Incident pages** (`/incidents/[id]`) with timeline (Investigating, Identified, Monitoring, Resolved), affected components by region, customer impact and a post-incident report. The EU detokenize latency incident shows the region-pinning story: EU traffic was recovered in place, not failed over to another region.
- **History** (`/history`) by month with region, component and severity filters. Filters are kept in the URL so a filtered view can be shared.
- **Subscribe** (`/subscribe`): email, webhook, Slack or RSS/Atom, per region and per component. The demo validates input and shows a confirmation; it stores and sends nothing.
- **Machine-readable status** at `/api/status.json` and **Atom feeds** at `/feed/all.atom` and `/feed/<region>.atom`.
- Times are shown in the viewer's time zone, with UTC on hover.

### Status console (`/console`)

The internal tool PIIsafe's team would use to run the page. Full stack: Next.js route handlers on the Node runtime, MongoDB, server-side roles.

- **Demo sign-in** as **Editor** or **Approver**. There is no password; in production this is company SSO and the role comes from the identity provider's groups. The header shows the current role and switches it without losing your work.
- **Private sandbox per visitor.** Signing in creates a sandbox seeded with the sample data. Nothing you do reaches the public site or anyone else, and the sandbox is deleted 24 hours after it was created. **Reset sandbox** starts a fresh one.
- **Overview**: every component in all five regions as a compact matrix, open incidents, scheduled maintenance and drafts awaiting approval.
- **Change component status**: pick regions and components and set Operational, Degraded performance, Partial outage, Major outage or Maintenance.
- **Incidents**: open one (title, severity, regions, components, stage, customer message), then post updates through Investigating, Identified, Monitoring and Resolved. Every form has a live preview built from the public page's own components. Resolved incidents get a post-incident report template: customer impact, summary, root cause, what we changed.
- **Maintenance**: schedule a window in UTC with the author's local time shown beside it.
- **Approvals**: Editors save and submit drafts. Approvers see a diff of exactly what changes on the public page (headline, each component and region, new and changed text) and publish it or send it back with a comment. Publishing a **major outage** asks the approver for a stated reason (15+ characters) and a confirmation, the same idea as PIIsafe's "approve sensitive actions before they run".
- **Audit log**: every sign-in, draft, edit, submission, approval, send-back, publish and status change, with role, time, before and after, and reason. Filterable, exportable as JSON, append-only and hash-chained (each entry carries the SHA-256 of the one before; the page shows whether the chain verifies).
- **Public page preview** (`/console/preview`): the public overview, region views, incident pages and `status.json`, server-rendered from your sandbox so you can watch a published change land on the page customers would see.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4
- Vitest
- Inter Tight via `next/font` (self-hosted at build time); system monospace for IDs, timestamps and code
- No chart or UI libraries
- Console: MongoDB (official `mongodb` driver), `jose` for the signed session cookie, `zod` for input validation, `mongodb-memory-server` for local dev and tests

Every public route is prerendered at build time from the sample data and never touches the database, so the public site is identical for everyone. Client JavaScript there is limited to the uptime tooltips, local time formatting, the history filters and the subscribe form. Only `/console/*` and `/api/console/*` are server-rendered.

## Architecture

```
 Browser                                Next.js (Vercel, Node runtime)                      MongoDB
 -------                                ------------------------------                      -------
 /  /region/*  /incidents/*  /history -> prerendered HTML from data/*.ts (no DB, no session)
 /api/status.json  /feed/*.atom       -> static, seed data

 /console/* pages  --- cookie ------>   server components
                                        getConsole(): verify JWT cookie -> sandboxId, role
                                        loadState(sandboxId) ---------------------------->  sandboxes
                                        render matrix, diff, previews                       drafts
                                        (public components, sandbox data)                   published
 forms (client) -- POST JSON ------->   /api/console/actions                                audit (insert-only)
                                        1 origin check, body size limit, zod schema
                                        2 session from cookie (role never from the body)
                                        3 action budget: atomic $inc on the sandbox
                                        4 reduce(state, action) in lib/console/workflow.ts
                                          (role rules, stage rules, major-outage reason)
                                        5 insert new audit entries (unique sandboxId+seq)
                                        6 write drafts / published for that sandbox only
 sign-in, role switch, reset  ------>   /api/console/session, /api/console/reset (plain form posts, work without JS)
```

The rules live in one pure function, `reduce()` in `lib/console/workflow.ts`. The server calls it on every mutation with the role from the signed cookie; the browser only uses the same pure code to draw previews and diffs. Unit tests exercise it directly, and integration tests go through the route handlers against a real (in-memory) MongoDB.

### Data model (every document carries `sandboxId` and `expiresAt`)

| Collection  | Shape                                                                                                                                                                                | Notes                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `sandboxes` | `_id`, `createdAt`, `expiresAt`, `ipHash`, `actionCount`, `clockStart`, `nextId`                                                                                                     | One per visitor session. `ipHash` is an HMAC of the IP keyed with the session secret. |
| `drafts`    | `_id = sandboxId:DR-n`, payload (incident, update, report, maintenance or status), state (`draft`, `submitted`, `returned`, `published`), timestamps, return comment, publish reason |                                                                                       |
| `published` | `_id = sandboxId`, `incidents` (full records with embedded updates and reports, maintenance included), `overrides` (manual component statuses)                                       | Layered over the seed data with `mergeIncidents`.                                     |
| `audit`     | `seq`, `at`, `actor`, `action`, `target`, `summary`, `before`, `after`, `reason`, `prev`, `hash`                                                                                     | Insert and read only. Unique index on `(sandboxId, seq)`.                             |

Indexes are created idempotently on first connection: a TTL index (`expireAfterSeconds: 0` on `expiresAt`) on all four collections, the unique audit index, and lookup indexes.

### Security model

- **Roles are enforced on the server.** The role comes from a signed (HS256, `jose`), `HttpOnly`, `Secure`, `SameSite=Lax` cookie that expires with the sandbox. Request bodies cannot carry a role (strict schemas reject unknown keys). Editors cannot publish or send back (403); Approvers cannot write drafts (403); only submitted drafts can be published; a draft that no longer applies (for example an update to an incident resolved in the meantime) is refused; a major outage needs a 15+ character reason and an explicit confirmation (422).
- **Sandbox isolation.** Every query is scoped by the `sandboxId` from the verified cookie. Ids in request bodies are only looked up inside that sandbox, so sandbox B gets a 404 for sandbox A's drafts.
- **Append-only, hash-chained audit.** The audit collection is only reachable through a wrapper with `insertMany` and `list`; there is no update or delete code path (a test scans the source for one). Each entry stores the SHA-256 of the previous entry, and the unique `(sandboxId, seq)` index makes a rewrite or a concurrent double write fail. Reset deletes nothing: it moves you to a new sandbox and the old one expires.
- **Expiry.** Every document expires 24 hours after its sandbox was created (MongoDB TTL). Sessions expire at the same moment.
- **Abuse limits.** 10 new sandboxes per IP per hour (429), 300 actions per sandbox (429), 16 KB request bodies (413), bounded strings and arrays and enum ids via `zod` (400), and an Origin check on every mutation (403) on top of `SameSite=Lax`.
- **Rendering.** All user text is rendered as React text nodes; there is no `dangerouslySetInnerHTML` anywhere.
- **Headers.** The console gets a per-request nonce Content-Security-Policy (`script-src 'self' 'nonce-…' 'strict-dynamic'`, set in `proxy.ts`). Every route sends HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, a restrictive `Permissions-Policy`, `X-Frame-Options: DENY` and `frame-ancestors 'none'`. The prerendered public pages use a static policy that allows inline scripts, because static HTML cannot carry a per-request nonce and Next.js inlines its payload; they render only fixed sample data. See `SECURITY.md` for the threat model.
- `/console` is `noindex`, `nocache` and disallowed in `robots.txt`; the whole site also sends `X-Robots-Tag: noindex`.
- Writes after the audit insert (drafts, published) are not in a multi-document transaction; the audit insert goes first and fails on a conflict, which is enough for a demo but would move into a transaction in production.

### Environment variables

See `.env.example`. Nothing secret is committed.

| Variable         | Needed    | Purpose                                                                                                                                                                                   |
| ---------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`    | On Vercel | MongoDB connection string. Leave empty locally to use an in-memory MongoDB.                                                                                                               |
| `MONGODB_DB`     | No        | Database name, default `piisafe_status_demo`.                                                                                                                                             |
| `SESSION_SECRET` | On Vercel | 32+ random characters; signs session cookies and keys IP hashes. Locally a random per-process secret is used when it is missing.                                                          |
| `CRON_SECRET`    | On Vercel | Random value. Vercel Cron sends it as `Authorization: Bearer …` to `/api/health/db`; without it the route refuses to run on Vercel. Add it in the Vercel project's environment variables. |
| `CONSOLE_STORE`  | No        | `memory` forces the in-process store (no database at all).                                                                                                                                |

The Mongo client is cached on `globalThis`, so warm serverless invocations reuse the connection pool.

## Resilience

The console keeps working when MongoDB is asleep (a free Atlas M0 cluster pauses after long inactivity) or unreachable.

- **Two stores behind one interface** (`lib/server/store`): `MongoStore` and `MemoryStore` (in-process maps, seeded from the same sample data per sandbox, with the same 24-hour expiry, per-IP and per-sandbox limits, sandbox scoping and append-only audit enforced in code, and a cap of 500 live sandboxes per instance).
- **Chosen at runtime.** When `MONGODB_URI` is set and MongoDB answers a ping within 2.5 seconds, the console uses it; otherwise it falls back to memory. The decision is cached for 60 seconds, so a sleeping cluster costs one slow request a minute rather than every request. If MongoDB fails during a request, the store switches to memory for the next minute, API calls answer 503 with a clear message and pages show the sign-in screen instead of crashing. The server log gets one short line, with any connection string redacted.
- **Visible but quiet.** On the memory store the console header reads "Demo data mode: the database is asleep, so changes last for this session only." Sign-in needs no database: the demo role picker and the signed cookie work either way.
- **Limits of memory mode.** Data lives in one server instance, so it is lost on a cold start, and on Vercel a visitor whose requests land on another instance is asked to sign in again. That is acceptable for a demo and is why MongoDB is the default.
- **Keep-alive.** `vercel.json` schedules a daily Vercel Cron call to `GET /api/health/db` (the Hobby plan allows daily crons). The route pings MongoDB, which keeps a free cluster from pausing, and returns `{ ok, store, checkedAt }` with nothing else. It only runs for a request carrying `Authorization: Bearer $CRON_SECRET`, compared in constant time; set `CRON_SECRET` in Vercel's environment variables and Vercel sends it automatically.
- **Tested both ways.** The server integration suite runs once against MongoDB (`mongodb-memory-server`) and once against `MemoryStore`, and `tests/store-fallback.test.ts` points the app at an unreachable MongoDB and checks the fallback, the cached decision, a full sign-in and draft with no database, the 503 path and the health route's authorisation.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000; the console uses an in-memory MongoDB when MONGODB_URI is empty
npm test           # unit tests plus integration tests against an in-memory MongoDB
npm run build      # production build; public routes prerendered, console server-rendered
npm start          # serve the build on port 3210 (also falls back to in-memory MongoDB locally)
```

The first run downloads a MongoDB binary for `mongodb-memory-server` (about 70 MB, cached afterwards). In-memory data is lost when the server stops.

Other scripts: `typecheck`, `lint`, `format`, `format:check`, `test:watch`, `test:coverage`, `test:e2e`, `audit`, and `check` (typecheck, lint, format check and tests in one go). See `CONTRIBUTING.md`.

## Testing

| Layer         | Tool                             | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit          | Vitest                           | Rollup and uptime (`tests/status.test.ts`), the console workflow: stages, approval rules, major-outage reasons, audit chain, overrides, maintenance and reports (`tests/console.test.ts`, `tests/workflow-edges.test.ts`)                                                                                                                                                                                                                           |
| Integration   | Vitest + `mongodb-memory-server` | Route handlers against a real MongoDB: 403 for an Editor publishing, publish writes published and audit, sandbox isolation, the audit store has no update or delete path, unique `(sandboxId, seq)`, TTL indexes, rate and action limits, body limits, cross-site posts, forged cookies, expiry, safe redirects (`tests/server.test.ts` against both MongoDB and the in-memory store, `tests/server-edges.test.ts`, `tests/store-fallback.test.ts`) |
| Component     | React Testing Library + jsdom    | Sign-in role choice, incident form errors tied to fields, send-back and major-outage dialogs (driven by the real reducer), audit log filters, the uptime bar's keyboard tooltip (`tests/components`)                                                                                                                                                                                                                                                |
| End to end    | Playwright                       | The demo flow, Editor blocked from publishing in the UI and the API, the major-outage reason dialog, reset, two visitors in separate sandboxes (`e2e/demo-flow.spec.ts`)                                                                                                                                                                                                                                                                            |
| Accessibility | `@axe-core/playwright`           | Zero serious or critical violations on `/`, an incident page, the sign-in screen, `/console`, `/console/incidents/new`, `/console/approvals`, a draft review, `/console/audit` and `/console/preview` (`e2e/a11y.spec.ts`)                                                                                                                                                                                                                          |

Results on the last local run (23 Nov 2026):

- `npm run typecheck`, `npm run lint` (zero warnings) and `npm run format:check`: pass.
- `npm run test:coverage`: 120 tests in 8 files pass (the server suite runs against both stores). Line coverage: `lib/console` 99.4%, `lib/server` 94.2%, other `lib` 93.9%. Thresholds are enforced in `vitest.config.mts`.
- `npm run test:e2e`: 14 tests pass (5 flow, 9 axe).
- `npm audit`: 0 vulnerabilities (production and development).
- Lighthouse, mobile, local production build, median of 2 to 3 runs: `/` 73, an incident page 73, `/console` 74, `/console/incidents/new` 66 to 79, `/console/preview` 68. Accessibility 100 and Best practices 100 on all of them (SEO is held down only by the deliberate `noindex`). The machine these ran on is slow: Lighthouse flags its CPU, and the unchanged live site scored 70 on it in the same session, against 98 to 100 on PageSpeed Insights. Treat these as relative numbers; the public pages ship the same JavaScript as before.

## Demo flow

1. Open `/console` and sign in as **Editor**.
2. **New incident**: "Elevated detokenize errors in the EU region", Partial outage, region EU, components Detokenize API and Drop-in proxy, and a customer message. The preview on the right uses the public page's own banner. **Submit for approval**.
3. **Switch to Approver** in the header (same sandbox). The draft page shows the diff: the public headline goes from "Degraded performance in APAC" to "Partial outage in EU", two component cells change, and the new text is highlighted. **Publish**.
4. Open **Public page preview**: the overview, the EU region view, today's uptime bar, the new incident page and `status.json` all show it. The real public page at `/` is unchanged.
5. Optional: as Editor, set Vault storage in the UK to **Major outage** and submit; as Approver, Publish asks for a stated reason and a confirmation.
6. Open the **Audit log**: every step with role, time, before and after, the chain verified, and **Export JSON**. The seeded draft DR-1040 (resolving the APAC incident) is also waiting for an approver.

## Project structure

```
app/
  (public)/                 public site, prerendered, own header and footer
    page.tsx                overview, all regions
    region/[region]/        overview for one region
    incidents/[id]/         incident write-up
    history/  subscribe/
  api/status.json/route.ts  static JSON summary
  feed/[file]/route.ts      Atom feeds
  robots.ts                 disallows /console
  console/                  status console (server-rendered, noindex)
    page.tsx                overview matrix, approvals, open incidents, maintenance
    status/                 change component status
    incidents/ new/ [id]/   incidents, new incident, updates and post-incident report
    maintenance/ new/       maintenance list and scheduling
    approvals/              awaiting approval, sent back, published
    drafts/[id]/            draft review: diff, preview, publish or send back
    audit/                  audit log, filters, chain check
    preview/                sandbox preview of the public pages and status.json
  api/console/              session (sign in, switch role), sign-out, actions, reset, audit export
components/                 Header, Footer, Overview, IncidentArticle, UptimeBar, BarTooltips, LatencyChart, ...
components/console/         shell, nav and dialogs, forms with previews, matrix and diff views
data/
  components.ts             component groups and components
  incidents.ts              sample incidents and the fixed "as of" time
  latency.ts                24 h latency series from a seeded PRNG
  regions.ts
lib/
  status.ts                 rollup and uptime logic (pure functions)
  view.ts                   builds the page model for a region or all regions
  bar.ts                    uptime bar gradient
  summary.ts                /api/status.json shape
  console/
    workflow.ts             the rules: stages, validation, apply, diff, reduce()
    audit.ts  sha256.ts     append-only hash-chained audit log
    seed.ts                 seeded sandbox: audit trail and one pending draft
    merge.ts  clock.ts      seed plus published layer; the demo clock
  server/
    db.ts                   Mongo client cache, collections, indexes, insert-only audit store
    sandbox.ts              create, load, runAction, reset, limits
    session.ts  http.ts     signed cookie; body limits, origin check, zod parsing
    schemas.ts              zod schemas for every request
tests/
  status.test.ts            rollup and uptime (the original 24)
  console.test.ts           workflow, approval rules, audit chain, overrides
  server.test.ts            route handlers against an in-memory MongoDB
```

## Design decisions

- **Matches piisafe.io.** Same tokens (background `#fbfbfb`, card `#fff`, borders `#e0e0e0` / `#e9e9e9`, foreground `#171717`), Inter Tight, square black buttons, the faded grid behind page heroes, and the 10px-radius bordered cards from their FAQ. Header and footer follow theirs and link to the real pages; the footer's "Status page" item links here. Monochrome throughout, with muted colour only for service state.
- **Status rollup is pure and tested.** A component's state per region comes from open incidents. Across all regions, a major outage in only some regions rolls up to a partial outage. A group takes its worst component, and the page takes its worst group, then names the affected regions so a customer pinned elsewhere can see they are fine.
- **Uptime counts real downtime only.** Major outage minutes count fully, partial outage minutes at 30%, degraded performance and maintenance not at all (they still colour the bar). Today is measured up to now, so a fresh outage is not diluted by minutes that have not happened yet. Uptime is floored, never rounded up to 100%.
- **Accessible uptime bars.** Each bar is one element painted with a CSS gradient (runs of the same state merged) and cut into day cells with a mask, so twelve bars are twelve DOM nodes and twelve tab stops, not a thousand. A single shared tooltip is driven by event delegation; keyboard users get the same information through a polite live region.
- **Deterministic sample data.** Incidents are hand-written against a fixed "as of" time; daily bars are derived from those incidents; latency comes from a seeded PRNG. Every build is identical.
- **Not indexed.** `X-Robots-Tag: noindex` from `vercel.json` and a robots meta tag.
- **The console is the same product.** Same tokens, type and square buttons as the public page, a left nav, tables with thin dividers, and one focal point per screen: the matrix on the overview, the diff on a review. Previews reuse the public components (`IncidentBanner`, `IncidentArticle`, `Overview`) rather than imitations, so what the author sees is what customers get.
- **The latest published action wins.** A manual component status overrides what incidents imply until an incident on the same component and region is published, which takes it back. Manual statuses colour today's bar and count against today's uptime from the minute they were published.
- **One rulebook.** `reduce()` holds every rule and is pure, so the server enforces it and the browser reuses it for previews. Times on published updates are stamped at publish, not at save.
- **Demo clock.** Each sandbox's clock starts at the sample data's moment (23 Nov 2026, 13:40 UTC) and runs in real time, so new incidents line up with the seeded ones and today's bar.
- **Separation of duties.** The person who writes an update is not the one who publishes it. Only Editors draft; only Approvers publish or send back.
