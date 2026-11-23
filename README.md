# PIIsafe status page (concept)

A public status page for [PIIsafe](https://piisafe.io), the privacy vault by Orthoplex, built as if it shipped with piisafe.io.

PIIsafe's FAQ says "Status page published" and the Features page lists "Status page and incident reports", but the footer on every page still reads "Status page (coming soon)" and `status.piisafe.io` redirects to the homepage. For a product sold to security reviewers on a 99.99% availability target and region-pinned vaults, the status page is one of the first things a buyer checks. This is that page.

**Live demo:** https://piisafe-status-concept.vercel.app

Concept by Abdullahi Afolabi. Sample data. Not affiliated with Orthoplex or PIIsafe.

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

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4
- Vitest
- Inter Tight via `next/font` (self-hosted at build time); system monospace for IDs, timestamps and code
- No chart or UI libraries

Every route is prerendered at build time. Client JavaScript is limited to the uptime tooltips, local time formatting, the history filters and the subscribe form.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # status rollup and uptime tests
npm run build      # production build, all routes prerendered
npm start          # serve the build on port 3210
```

## Project structure

```
app/
  page.tsx                  overview, all regions
  region/[region]/page.tsx  overview for one region
  incidents/[id]/page.tsx   incident write-up
  history/page.tsx          incident history
  subscribe/page.tsx        subscribe form
  api/status.json/route.ts  static JSON summary
  feed/[file]/route.ts      Atom feeds
components/                 Header, Footer, Overview, UptimeBar, BarTooltips, LatencyChart, ...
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
tests/status.test.ts
```

## Design decisions

- **Matches piisafe.io.** Same tokens (background `#fbfbfb`, card `#fff`, borders `#e0e0e0` / `#e9e9e9`, foreground `#171717`), Inter Tight, square black buttons, the faded grid behind page heroes, and the 10px-radius bordered cards from their FAQ. Header and footer follow theirs and link to the real pages; the footer's "Status page" item links here. Monochrome throughout, with muted colour only for service state.
- **Status rollup is pure and tested.** A component's state per region comes from open incidents. Across all regions, a major outage in only some regions rolls up to a partial outage. A group takes its worst component, and the page takes its worst group, then names the affected regions so a customer pinned elsewhere can see they are fine.
- **Uptime counts real downtime only.** Major outage minutes count fully, partial outage minutes at 30%, degraded performance and maintenance not at all (they still colour the bar). Today is measured up to now, so a fresh outage is not diluted by minutes that have not happened yet. Uptime is floored, never rounded up to 100%.
- **Accessible uptime bars.** Each bar is one element painted with a CSS gradient (runs of the same state merged) and cut into day cells with a mask, so twelve bars are twelve DOM nodes and twelve tab stops, not a thousand. A single shared tooltip is driven by event delegation; keyboard users get the same information through a polite live region.
- **Deterministic sample data.** Incidents are hand-written against a fixed "as of" time; daily bars are derived from those incidents; latency comes from a seeded PRNG. Every build is identical.
- **Not indexed.** `X-Robots-Tag: noindex` from `vercel.json` and a robots meta tag.
