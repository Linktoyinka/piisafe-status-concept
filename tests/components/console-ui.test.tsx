// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuditLog } from "@/components/console/AuditLog";
import { DraftActions, IncidentForm } from "@/components/console/forms";
import { SignInScreen } from "@/components/console/Shell";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { seedState } from "@/lib/console/seed";
import type { ConsoleState } from "@/lib/console/types";
import { reduce } from "@/lib/console/workflow";
import { fakeServer, router } from "../support/console-mocks";

vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/console/approvals" }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...rest }: { href: string; children: React.ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const empty = { incidents: [], overrides: [] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("sign-in", () => {
  it("offers Editor and Approver, defaults to Editor, and posts the choice with the return path", async () => {
    const user = userEvent.setup();
    const { container } = render(<SignInScreen />);
    const editor = screen.getByRole("radio", { name: /^Editor/ });
    const approver = screen.getByRole("radio", { name: /^Approver/ });
    expect(editor).toBeChecked();
    await user.click(approver);
    expect(approver).toBeChecked();
    expect(editor).not.toBeChecked();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("action", "/api/console/session");
    expect(form).toHaveAttribute("method", "post");
    expect(container.querySelector('input[name="next"]')).toHaveValue("/console/approvals");
    expect(screen.getByRole("group", { name: "Role" })).toBeInTheDocument();
  });
});

describe("incident form", () => {
  it("ties server validation errors to their fields and summarises them", async () => {
    const user = userEvent.setup();
    fakeServer({ ...seedState(0), role: "editor" });
    render(<IncidentForm published={empty} now={AS_OF} role="editor" />);

    await user.click(screen.getByRole("button", { name: "Submit for approval" }));

    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent("Fix the highlighted fields.");
    expect(within(summary).getByRole("link", { name: /Title:/ })).toHaveAttribute("href", "#f-title");
    await waitFor(() => expect(summary).toHaveFocus());

    const title = screen.getByRole("textbox", { name: "Title" });
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveAccessibleDescription(/Give the incident a title/);
    expect(screen.getByRole("group", { name: "Components" })).toHaveAccessibleDescription(/at least one affected component/);
    expect(screen.getByRole("textbox", { name: "Message to customers" })).toHaveAccessibleDescription(/20 characters or more/);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("previews the public headline as the author fills it in, then saves and opens the draft", async () => {
    const user = userEvent.setup();
    const server = fakeServer({ ...seedState(0), role: "editor" });
    render(<IncidentForm published={empty} now={AS_OF} role="editor" />);

    // Paste rather than type: every keystroke re-renders the live preview, which is slow under coverage.
    await user.click(screen.getByRole("textbox", { name: "Title" }));
    await user.paste("Elevated detokenize errors in the EU region");
    await user.click(screen.getByRole("checkbox", { name: "EU" }));
    await user.click(screen.getByRole("checkbox", { name: /^Detokenize API/ }));
    await user.click(screen.getByRole("textbox", { name: "Message to customers" }));
    await user.paste("Some detokenize calls in the EU region are failing.");

    const preview = screen.getByRole("complementary", { name: "Preview" });
    expect(within(preview).getByText("Partial outage in EU")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit for approval" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/console/drafts/DR-1041"));
    expect(server.state().drafts[0]!.state).toBe("submitted");
  });
});

function withMajorDraft(): ConsoleState {
  const s = reduce(
    { ...seedState(0), role: "editor" },
    {
      type: "save",
      submit: true,
      payload: { kind: "status", changes: [{ component: "vault-storage", region: "uk", status: "major" }], note: "" },
    },
    AS_OF,
    INCIDENTS,
  ).state;
  return { ...s, role: "approver" };
}

describe("approval dialogs", () => {
  it("send back requires a comment, shown on the field", async () => {
    const user = userEvent.setup();
    const state = { ...seedState(0), role: "approver" as const };
    const server = fakeServer(state);
    render(<DraftActions draft={state.drafts[0]!} role="approver" requiresReason={false} editHref="#" />);

    await user.click(screen.getByRole("button", { name: "Send back" }));
    const dialog = screen.getByRole("dialog", { name: "Send back to the editor" });
    const comment = within(dialog).getByRole("textbox", { name: "What should change?" });
    expect(comment).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Send back" }));
    await waitFor(() => expect(comment).toHaveAttribute("aria-invalid", "true"));
    expect(comment).toHaveAccessibleDescription("Tell the editor what to change.");

    await user.type(comment, "Say when the backlog drained.");
    await user.click(within(dialog).getByRole("button", { name: "Send back" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Sent back to the editor");
    expect(server.state().drafts.find((d) => d.id === "DR-1040")!.returnedComment).toBe("Say when the backlog drained.");
  });

  it("publishing a major outage requires a reason and a confirmation", async () => {
    const user = userEvent.setup();
    const state = withMajorDraft();
    const server = fakeServer(state);
    const draft = state.drafts[0]!;
    render(<DraftActions draft={draft} role="approver" requiresReason editHref="#" />);

    await user.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = screen.getByRole("dialog", { name: "Publish a major outage" });
    const reason = within(dialog).getByRole("textbox", { name: "Reason" });
    const confirm = within(dialog).getByRole("checkbox");
    expect(reason).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Publish major outage" }));
    await waitFor(() => expect(reason).toHaveAttribute("aria-invalid", "true"));
    expect(reason).toHaveAccessibleDescription(/at least 15 characters/);
    expect(confirm).toHaveAccessibleDescription(/Confirm that you have checked/);

    await user.type(reason, "UK vault reads failing in two of three AZs.");
    await user.click(within(dialog).getByRole("button", { name: "Publish major outage" }));
    await waitFor(() => expect(confirm).toHaveAttribute("aria-invalid", "true"));
    expect(reason).not.toHaveAttribute("aria-invalid");

    await user.click(confirm);
    await user.click(within(dialog).getByRole("button", { name: "Publish major outage" }));
    const done = await screen.findByRole("status");
    expect(done).toHaveTextContent("Published");
    await waitFor(() => expect(done).toHaveFocus());
    expect(server.state().published.overrides).toEqual([
      expect.objectContaining({ component: "vault-storage", region: "uk", status: "major" }),
    ]);
  });

  it("an Editor sees no publish control on a submitted draft", () => {
    const state = seedState(0);
    render(<DraftActions draft={state.drafts[0]!} role="editor" requiresReason={false} editHref="#" />);
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(screen.getByText(/Waiting for an Approver/)).toBeInTheDocument();
  });
});

describe("audit log", () => {
  it("filters by actor, action and text, and mirrors the filter in the URL", async () => {
    const user = userEvent.setup();
    const entries = [...seedState(0).audit];
    render(<AuditLog entries={entries} initial={{ actor: "", action: "", q: "" }} />);

    const count = () => screen.getAllByRole("row").length - 1;
    expect(count()).toBe(entries.length);

    await user.selectOptions(screen.getByRole("combobox", { name: "Actor" }), "editor");
    const editorRows = entries.filter((e) => e.actor === "editor").length;
    expect(count()).toBe(editorRows);
    expect(screen.getByRole("status")).toHaveTextContent(`Showing ${editorRows} of ${entries.length}`);
    for (const row of screen.getAllByRole("row").slice(1)) expect(row).toHaveTextContent("Editor");
    expect(window.location.search).toBe("?actor=editor");

    await user.selectOptions(screen.getByRole("combobox", { name: "Actor" }), "");
    await user.selectOptions(screen.getByRole("combobox", { name: "Action" }), "component.status_changed");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "Canada");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).toHaveTextContent(/Status changed.*Canada/s);

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(count()).toBe(entries.length);
  });
});
