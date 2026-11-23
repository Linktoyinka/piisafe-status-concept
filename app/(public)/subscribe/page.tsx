import { SubscribeForm } from "@/components/SubscribeForm";
import { COMPONENTS, GROUPS } from "@/data/components";
import { REGIONS } from "@/data/regions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Subscribe to updates" };

export default function SubscribePage() {
  return (
    <>
      <section className="page-hero py-12 text-center md:py-16">
        <div className="container-ms relative z-[1]">
          <h1 className="mx-auto max-w-[40rem] text-[34px] font-medium leading-[1.15] tracking-[-0.03em] text-ink md:text-[45px] md:leading-[52px]">
            Subscribe to updates
          </h1>
          <p className="mx-auto mt-4 max-w-[38rem] text-base leading-6 text-body">
            Hear about incidents and maintenance only for the regions your vaults are pinned to and the parts of PIIsafe you use.
          </p>
        </div>
      </section>
      <div className="mx-auto w-[min(100%-2.5rem,46rem)] py-10 md:py-14">
        <SubscribeForm
          regions={REGIONS.map((r) => ({ id: r.id, label: r.label }))}
          groups={GROUPS.map((g) => ({
            id: g.id,
            name: g.name,
            components: COMPONENTS.filter((c) => c.group === g.id).map((c) => ({ id: c.id, name: c.name })),
          }))}
        />
      </div>
    </>
  );
}
