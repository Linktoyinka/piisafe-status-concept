// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BarTooltips } from "@/components/BarTooltips";
import { UptimeBar } from "@/components/UptimeBar";
import { INCIDENTS } from "@/data/incidents";
import { buildView } from "@/lib/view";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn() } }));
// Stable like the real app router, so the delegated listeners are not re-bound on every render.
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const titles = Object.fromEntries(INCIDENTS.map((i) => [i.id, i.title]));

function renderEuDetokenize() {
  const c = buildView("eu")
    .groups.flatMap((g) => g.components)
    .find((x) => x.component.id === "detokenize-api")!;
  render(
    <>
      <UptimeBar name={c.component.name} days={c.days} uptime={c.uptime} />
      <BarTooltips titles={titles} />
    </>,
  );
  return c;
}

describe("uptime bar keyboard tooltip", () => {
  it("reads each day with the arrow keys and opens the incident with Enter", async () => {
    const user = userEvent.setup();
    const c = renderEuDetokenize();
    const bar = screen.getByRole("group", { name: /Detokenize API: .* uptime over the last 90 days/ });

    await user.tab();
    expect(bar).toHaveFocus();
    const tooltip = screen.getByRole("tooltip", { hidden: true });
    expect(tooltip).toBeVisible();
    expect(tooltip).toHaveTextContent("Nov 23, 2026");
    expect(tooltip).toHaveTextContent("Operational");

    // 4 Nov 2026 is 19 days before the last day: the EU detokenize latency incident.
    const back = c.days.length - 1 - c.days.findIndex((d) => d.date === "2026-11-04");
    for (let i = 0; i < back; i++) await user.keyboard("{ArrowLeft}");
    expect(tooltip).toHaveTextContent("Wed, Nov 4, 2026");
    expect(tooltip).toHaveTextContent("Partial outage");
    expect(screen.getByRole("link", { name: "Elevated detokenize latency in the EU region" })).toHaveAttribute(
      "href",
      "/incidents/eu-detokenize-latency",
    );
    expect(document.querySelector("[aria-live=polite]")).toHaveTextContent(/Nov 4, 2026\. Partial outage\. .* Press Enter to open\./);

    await user.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/incidents/eu-detokenize-latency");

    await user.keyboard("{Home}");
    expect(tooltip).toHaveTextContent("Aug 26, 2026");
    await user.keyboard("{Escape}");
    expect(tooltip).not.toBeVisible();
  });
});
