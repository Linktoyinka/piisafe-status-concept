import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as actionsPOST } from "@/app/api/console/actions/route";
import { POST as sessionPOST } from "@/app/api/console/session/route";
import { GET as healthGET } from "@/app/api/health/db/route";
import { getConsole } from "@/lib/server/console-data";
import { errorResponse } from "@/lib/server/http";
import { getStore, isMongoUnavailable, resetStoreChoice } from "@/lib/server/store";

const token = vi.hoisted(() => ({ value: "" }));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => (token.value ? { value: token.value } : undefined) }),
}));

// Nothing listens on port 9, so the connection is refused: the same as a paused Atlas cluster from the app's side.
const UNREACHABLE = "mongodb://127.0.0.1:9/piisafe?directConnection=true&serverSelectionTimeoutMS=1500";
const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

const post = (path: string, body: unknown, cookie = "") =>
  new Request(`http://localhost:3210${path}`, {
    method: "POST",
    headers: { host: "localhost:3210", "content-type": "application/json", "x-forwarded-for": "203.0.113.50", cookie },
    body: JSON.stringify(body),
  });
const health = (auth?: string) =>
  healthGET(new Request("http://localhost:3210/api/health/db", { headers: auth ? { authorization: auth } : {} }));

beforeAll(() => {
  process.env.MONGODB_URI = UNREACHABLE;
  delete process.env.CONSOLE_STORE;
  resetStoreChoice();
});

afterAll(() => {
  delete process.env.MONGODB_URI;
  delete process.env.CRON_SECRET;
  warn.mockRestore();
});

describe("when MongoDB is unreachable", () => {
  it("falls back to the in-memory store within the ping timeout, and logs no connection string", async () => {
    const started = Date.now();
    expect((await getStore()).kind).toBe("memory");
    expect(Date.now() - started).toBeLessThan(4_000);
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toContain("MongoDB unavailable");
    expect(logged).not.toContain("mongodb://127.0.0.1");
  });

  it("caches the decision, so later requests do not wait on the ping", async () => {
    const started = Date.now();
    expect((await getStore()).kind).toBe("memory");
    expect(Date.now() - started).toBeLessThan(50);
  });

  it("still signs in and runs the workflow with no database", async () => {
    const res = await sessionPOST(post("/api/console/session", { role: "editor" }));
    expect(res.status).toBe(200);
    const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const saved = await actionsPOST(
      post(
        "/api/console/actions",
        {
          type: "save",
          submit: true,
          payload: {
            kind: "status",
            changes: [{ component: "vault-storage", region: "uk", status: "degraded" }],
            note: "",
          },
        },
        cookie,
      ),
    );
    expect(saved.status).toBe(200);

    token.value = cookie.split("=")[1] ?? "";
    const ctx = await getConsole();
    expect(ctx?.storeKind).toBe("memory");
    expect(ctx?.state.drafts.some((d) => d.state === "submitted" && d.payload.kind === "status")).toBe(true);
  });

  it("turns a MongoDB failure in a request into a 503 and switches to memory", async () => {
    const e = Object.assign(new Error("connection reset"), { name: "MongoNetworkError" });
    expect(isMongoUnavailable(e)).toBe(true);
    expect(isMongoUnavailable(Object.assign(new Error("dup"), { name: "MongoServerError" }))).toBe(false);
    const res = errorResponse(e);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("store_unavailable");
    expect((await getStore()).kind).toBe("memory");
  });
});

describe("health check for the daily keep-alive cron", () => {
  it("reports the store without secrets when no CRON_SECRET is set locally", async () => {
    const res = await health();
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: false, store: "memory" });
    expect(Object.keys(body).sort()).toEqual(["checkedAt", "ok", "store"]);
  });

  it("only answers Vercel Cron's bearer token when CRON_SECRET is set", async () => {
    process.env.CRON_SECRET = "test-cron-secret-value";
    expect((await health()).status).toBe(401);
    expect((await health("Bearer wrong")).status).toBe(401);
    expect((await health("test-cron-secret-value")).status).toBe(401);
    const ok = await health("Bearer test-cron-secret-value");
    expect(ok.status).toBe(503); // authorised; the database is still unreachable
    expect(JSON.stringify(await ok.json())).not.toContain("test-cron-secret-value");
  });
});
