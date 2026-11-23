import { componentById } from "@/data/components";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { REGIONS, regionLabel } from "@/data/regions";
import { UPDATE_LABEL } from "@/lib/format";
import { STATUS_URL } from "@/lib/site";
import { STATUS_LABEL } from "@/lib/status";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ file: "all.atom" }, ...REGIONS.map((r) => ({ file: `${r.id}.atom` }))];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Atom 1.0 feed of incidents, newest update first. One feed per region plus one for everything. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const region = file.replace(/\.atom$/, "");
  const items = INCIDENTS.filter((i) => region === "all" || i.regions.includes(region as never) || i.regions.includes("global"));
  const scope = region === "all" ? "all regions" : regionLabel(region);
  const self = `${STATUS_URL}/feed/${file}`;

  const entries = items
    .map((i) => {
      const url = `${STATUS_URL}/incidents/${i.id}`;
      const updated = i.updates[0]?.at ?? i.startedAt;
      const body = [
        `<p><strong>${esc(STATUS_LABEL[i.impact])}</strong>. Regions: ${esc(i.regions.map(regionLabel).join(", "))}. Components: ${esc(
          i.components.map((c) => componentById(c)?.name ?? c).join(", "),
        )}.</p>`,
        ...i.updates.map(
          (u) => `<p><strong>${UPDATE_LABEL[u.status]}</strong> (${u.at.slice(0, 16).replace("T", " ")} UTC). ${esc(u.body)}</p>`,
        ),
      ].join("");
      return `  <entry>
    <id>${url}</id>
    <title>${esc(i.title)}</title>
    <link rel="alternate" type="text/html" href="${url}"/>
    <published>${i.updates.at(-1)?.at ?? i.startedAt}</published>
    <updated>${updated}</updated>
    <summary>${esc(i.customerImpact)}</summary>
    <content type="html">${esc(body)}</content>
  </entry>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${self}</id>
  <title>PIIsafe status: ${esc(scope)}</title>
  <subtitle>Incidents and maintenance for PIIsafe, ${esc(scope)}. Sample data.</subtitle>
  <link rel="self" type="application/atom+xml" href="${self}"/>
  <link rel="alternate" type="text/html" href="${STATUS_URL}/"/>
  <updated>${AS_OF}</updated>
  <author><name>PIIsafe</name></author>
${entries}
</feed>
`;
  return new Response(xml, { headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
}
