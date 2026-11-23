import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET as auditGET } from "@/app/api/console/audit/route";
import { POST as resetPOST } from "@/app/api/console/reset/route";
import { POST as sessionPOST } from "@/app/api/console/session/route";
import { POST as signOutPOST } from "@/app/api/console/sign-out/route";
import { getConsole } from "@/lib/server/console-data";
import { getDb } from "@/lib/server/db";
import { errorResponse, safeNext } from "@/lib/server/http";
import { verifySession } from "@/lib/server/session";

const token = vi.hoisted(() => ({ value: "" }));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => (token.value ? { value: token.value } : undefined) }),
}));

let ip = 0;
const form = (body: string, extra: Record<string, string> = {}) =>
  new Request("http://localhost:3210/api/console/session", {
    method: "POST",
    headers: {
      host: "localhost:3210",
      "content-type": "application/x-www-form-urlencoded",
      "x-forwarded-for": `198.18.0.${++ip}`,
      ...extra,
    },
    body,
  });
const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

beforeAll(async () => {
  delete process.env.MONGODB_URI;
  await getDb();
});

describe("form posts (work without JavaScript)", () => {
  it("signs in and redirects to a safe console path only", async () => {
    const ok = await sessionPOST(form("role=editor&next=%2Fconsole%2Faudit%3Factor%3Deditor"));
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe("/console/audit?actor=editor");

    for (const next of ["https://evil.example/", "//evil.example", "/console/../../etc", "/consoleX", "/console\\evil"]) {
      const res = await sessionPOST(form(`role=approver&next=${encodeURIComponent(next)}`));
      expect(res.headers.get("location"), next).toBe("/console");
    }
  });

  it("rejects an unknown role and malformed JSON", async () => {
    expect((await sessionPOST(form("role=admin"))).status).toBe(400);
    const bad = new Request("http://localhost:3210/api/console/session", {
      method: "POST",
      headers: { host: "localhost:3210", "content-type": "application/json" },
      body: "{not json",
    });
    expect((await sessionPOST(bad)).status).toBe(400);
  });

  it("signs out by clearing the cookie", () => {
    const res = signOutPOST(
      new Request("http://localhost:3210/api/console/sign-out", { method: "POST", headers: { host: "localhost:3210" } }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("resets with a plain form post", async () => {
    const cookie = cookieOf(await sessionPOST(form("role=editor")));
    const res = await resetPOST(
      new Request("http://localhost:3210/api/console/reset", {
        method: "POST",
        headers: { host: "localhost:3210", cookie, "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": "198.18.1.1" },
        body: "",
      }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/console");
  });
});

describe("expiry and errors", () => {
  it("an expired sandbox is treated as signed out", async () => {
    const cookie = cookieOf(await sessionPOST(form("role=approver")));
    const s = (await verifySession(cookie.split("=")[1]))!;
    await (
      await getDb()
    )
      .collection("sandboxes")
      .updateOne({ _id: s.sandboxId as never }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await auditGET(new Request("http://localhost:3210/api/console/audit", { headers: { host: "localhost:3210", cookie } }));
    expect(res.status).toBe(401);
  });

  it("hides internal errors behind a generic 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse(new Error("database password is hunter2"));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("hunter2");
    spy.mockRestore();
  });

  it("safeNext only accepts console paths", () => {
    expect(safeNext(42)).toBe("/console");
    expect(safeNext("/console")).toBe("/console");
    expect(safeNext("/console/drafts/DR-1040")).toBe("/console/drafts/DR-1040");
  });
});

describe("server components' data loader", () => {
  it("returns null when signed out and the sandbox when signed in", async () => {
    token.value = "";
    expect(await getConsole()).toBeNull();
    token.value = "not-a-jwt";
    expect(await getConsole()).toBeNull();
    token.value = cookieOf(await sessionPOST(form("role=editor"))).split("=")[1] ?? "";
    const ctx = await getConsole();
    expect(ctx?.session.role).toBe("editor");
    expect(ctx?.state.drafts.map((d) => d.id)).toEqual(["DR-1040"]);
    expect(ctx?.incidents.length).toBeGreaterThan(10);
  });
});
