import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { POST as actionsPOST } from "@/app/api/console/actions/route";
import { GET as auditGET } from "@/app/api/console/audit/route";
import { POST as resetPOST } from "@/app/api/console/reset/route";
import { POST as sessionPOST } from "@/app/api/console/session/route";
import { GET as previewJSON } from "@/app/console/preview/status.json/route";
import { verifyChain } from "@/lib/console/audit";
import { LIMITS } from "@/lib/server/config";
import { collections, getDb } from "@/lib/server/db";
import { loadState } from "@/lib/server/sandbox";
import { verifySession } from "@/lib/server/session";
import { getStore, resetStoreChoice } from "@/lib/server/store";
import { AuditConflictError } from "@/lib/server/store/types";

const ORIGIN = "http://localhost:3210";
let ipCounter = 0;

function req(path: string, init: { method?: string; body?: unknown; cookie?: string; ip?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { host: "localhost:3210", "x-forwarded-for": init.ip ?? "203.0.113.1", ...init.headers };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.body !== undefined) headers["content-type"] ??= "application/json";
  return new Request(`${ORIGIN}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers,
    body: init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body),
  });
}

function cookieFrom(res: Response): string {
  const set = res.headers.get("set-cookie") ?? "";
  return set.split(";")[0] ?? "";
}

/** Signs in from a fresh IP (so tests do not share a rate-limit bucket) and returns the cookie. */
async function signIn(
  role: "editor" | "approver",
  cookie?: string,
  ip = `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`,
) {
  const res = await sessionPOST(req("/api/console/session", { body: { role }, cookie, ip }));
  expect(res.status).toBe(200);
  return { cookie: cookieFrom(res) || cookie!, res };
}

const act = (cookie: string, body: unknown) => actionsPOST(req("/api/console/actions", { body, cookie }));

const euIncident = {
  kind: "incident",
  title: "Elevated detokenize errors in the EU region",
  impact: "partial",
  regions: ["eu"],
  components: ["detokenize-api"],
  stage: "investigating",
  body: "Some detokenize requests in the EU region are returning 503. We are investigating.",
  customerImpact: "",
};

async function sandboxOf(cookie: string) {
  return (await verifySession(cookie.split("=").slice(1).join("=")))!.sandboxId;
}

beforeAll(async () => {
  delete process.env.MONGODB_URI;
  await getDb();
});

/* --------------------------------------- the same suite against both stores */

describe.each(["mongo", "memory"] as const)("%s store", (kind) => {
  beforeAll(async () => {
    if (kind === "memory") process.env.CONSOLE_STORE = "memory";
    else delete process.env.CONSOLE_STORE;
    resetStoreChoice();
    expect((await getStore()).kind).toBe(kind);
  });

  const defaults = { ...LIMITS };
  afterEach(() => Object.assign(LIMITS, defaults));

  describe("session", () => {
    it("sets a signed, httpOnly, secure, SameSite=Lax cookie", async () => {
      const { res } = await signIn("editor");
      const set = res.headers.get("set-cookie")!;
      expect(set).toMatch(/^pii_console=/);
      expect(set).toContain("HttpOnly");
      expect(set).toContain("Secure");
      expect(set).toContain("SameSite=Lax");
    });

    it("switching role keeps the same sandbox", async () => {
      const { cookie } = await signIn("editor");
      const a = await sandboxOf(cookie);
      const { cookie: c2 } = await signIn("approver", cookie);
      expect(await sandboxOf(c2)).toBe(a);
      expect((await verifySession(c2.split("=")[1]))!.role).toBe("approver");
    });

    it("rejects requests without a session, and forged cookies", async () => {
      expect((await act("", { type: "submit", draftId: "DR-1040" })).status).toBe(401);
      const { cookie } = await signIn("approver");
      const [name, token = ""] = cookie.split("=");
      const [h, p = ""] = token.split(".");
      const forged = JSON.parse(Buffer.from(p, "base64url").toString());
      forged.role = "approver";
      forged.sid = "0".repeat(24);
      const bad = `${name}=${h}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${token.split(".")[2]}`;
      expect((await act(bad, { type: "publish", draftId: "DR-1040" })).status).toBe(401);
    });
  });

  describe("roles are enforced on the server", () => {
    it("an Editor cannot publish (403), an Approver can, and publishing writes published + audit", async () => {
      const { cookie } = await signIn("editor");
      const saved = await act(cookie, { type: "save", payload: euIncident, submit: true });
      expect(saved.status).toBe(200);
      const { draftId } = await saved.json();

      const denied = await act(cookie, { type: "publish", draftId });
      expect(denied.status).toBe(403);
      expect((await denied.json()).error.code).toBe("forbidden");

      const { cookie: approver } = await signIn("approver", cookie);
      const ok = await act(approver, { type: "publish", draftId });
      expect(ok.status).toBe(200);
      const { incidentId } = await ok.json();

      const state = (await loadState(await sandboxOf(approver), "approver"))!;
      expect(state.published.incidents.map((i) => i.id)).toContain(incidentId);
      expect(state.audit.slice(-3).map((e) => e.action)).toEqual(["draft.approved", "page.published", "component.status_changed"]);
      expect(verifyChain(state.audit).ok).toBe(true);

      // The sandbox preview JSON reflects it.
      const preview = await (await previewJSON(req("/console/preview/status.json", { cookie: approver }))).json();
      expect(preview.regions.eu.status).toBe("partial");
      expect(preview.incidents.map((i: { id: string }) => i.id)).toContain(incidentId);
    });

    it("an Approver cannot write drafts (403)", async () => {
      const { cookie } = await signIn("approver");
      expect((await act(cookie, { type: "save", payload: euIncident })).status).toBe(403);
    });

    it("a major outage needs a reason of 15+ characters and a confirmation (422)", async () => {
      const { cookie } = await signIn("editor");
      const { draftId } = await (await act(cookie, { type: "save", payload: { ...euIncident, impact: "major" }, submit: true })).json();
      const { cookie: approver } = await signIn("approver", cookie);
      const r1 = await act(approver, { type: "publish", draftId, reason: "short", confirmed: true });
      expect(r1.status).toBe(422);
      expect((await r1.json()).error.fields.reason).toBeTruthy();
      const r2 = await act(approver, { type: "publish", draftId, reason: "EU 503 rate above 40% for ten minutes", confirmed: true });
      expect(r2.status).toBe(200);
    });

    it("the role in the body is ignored; only the cookie counts", async () => {
      const { cookie } = await signIn("editor");
      const r = await act(cookie, { type: "publish", draftId: "DR-1040", role: "approver" });
      expect(r.status).toBe(400); // unknown key rejected by the strict schema
    });
  });

  describe("sandbox isolation", () => {
    it("sandbox B cannot see or act on sandbox A's drafts", async () => {
      const { cookie: a } = await signIn("editor");
      const { draftId } = await (await act(a, { type: "save", payload: euIncident, submit: true })).json();
      const { cookie: b } = await signIn("approver");
      expect(await sandboxOf(a)).not.toBe(await sandboxOf(b));

      const stateB = (await loadState(await sandboxOf(b), "approver"))!;
      expect(stateB.drafts.map((d) => d.id)).not.toContain(draftId);
      const r = await act(b, { type: "publish", draftId });
      expect(r.status).toBe(404);

      const stateA = (await loadState(await sandboxOf(a), "editor"))!;
      expect(stateA.drafts.find((d) => d.id === draftId)!.state).toBe("submitted");
      expect(stateA.published.incidents).toHaveLength(0);
    });

    it("reset moves the session to a fresh sandbox and leaves the old one untouched", async () => {
      const { cookie } = await signIn("editor");
      await act(cookie, { type: "save", payload: euIncident });
      const before = await sandboxOf(cookie);
      const oldAudit = (await loadState(before, "editor"))!.audit.length;
      const res = await resetPOST(req("/api/console/reset", { body: {}, cookie, ip: `192.0.2.${kind === "mongo" ? 77 : 78}` }));
      expect(res.status).toBe(200);
      const after = await sandboxOf(cookieFrom(res));
      expect(after).not.toBe(before);
      expect((await loadState(after, "editor"))!.drafts.map((d) => d.id)).toEqual(["DR-1040"]);
      expect((await loadState(before, "editor"))!.audit).toHaveLength(oldAudit);
    });
  });

  describe("audit log", () => {
    it("refuses a second entry at the same position", async () => {
      const { cookie } = await signIn("editor");
      const sid = await sandboxOf(cookie);
      const store = await getStore();
      const last = (await store.listAudit(sid)).at(-1)!;
      await expect(store.appendAudit(sid, [{ ...last, summary: "rewritten" }], new Date(Date.now() + 60_000))).rejects.toBeInstanceOf(
        AuditConflictError,
      );
      expect((await store.listAudit(sid)).at(-1)!.summary).toBe(last.summary);
    });

    it("exports with the chain verified", async () => {
      const { cookie } = await signIn("approver");
      const res = await auditGET(req("/api/console/audit", { cookie }));
      expect(res.headers.get("content-disposition")).toContain("attachment");
      const body = await res.json();
      expect(body.chain.verified).toBe(true);
      expect(body.entries.length).toBeGreaterThan(20);
    });
  });

  describe("expiry and abuse limits", () => {
    it("sandboxes expire 24 hours after creation, and an expired sandbox is signed out", async () => {
      const { cookie } = await signIn("editor");
      const sb = (await (await getStore()).getSandbox(await sandboxOf(cookie), new Date()))!;
      expect(sb.expiresAt.getTime() - sb.createdAt.getTime()).toBe(LIMITS.sandboxTtlMs);

      LIMITS.sandboxTtlMs = 1_500;
      const { cookie: short } = await signIn("editor");
      await new Promise((r) => setTimeout(r, 1_700));
      expect((await act(short, { type: "save", payload: euIncident })).status).toBe(401);
    });

    it("limits sandbox creation per IP per hour (429)", async () => {
      const ip = `192.0.2.${kind === "mongo" ? 200 : 201}`;
      for (let i = 0; i < LIMITS.sandboxesPerIpPerHour; i++) await signIn("editor", undefined, ip);
      const res = await sessionPOST(req("/api/console/session", { body: { role: "editor" }, ip }));
      expect(res.status).toBe(429);
    });

    it("limits actions per sandbox (429)", async () => {
      LIMITS.actionsPerSandbox = 3;
      const { cookie } = await signIn("editor"); // signing in is action 1
      expect((await act(cookie, { type: "save", payload: euIncident })).status).toBe(200);
      expect((await act(cookie, { type: "save", payload: euIncident })).status).toBe(200);
      const r = await act(cookie, { type: "save", payload: euIncident });
      expect(r.status).toBe(429);
      expect((await r.json()).error.code).toBe("action_limit");
    });

    it("rejects oversized bodies (413), bad shapes (400) and cross-site posts (403)", async () => {
      const { cookie } = await signIn("editor");
      const big = { ...euIncident, body: "x".repeat(LIMITS.maxBodyBytes) };
      expect((await act(cookie, { type: "save", payload: big })).status).toBe(413);
      expect((await act(cookie, { type: "save", payload: { ...euIncident, components: ["not-a-component"] } })).status).toBe(400);
      expect((await act(cookie, { type: "save", payload: { ...euIncident, title: "x".repeat(200) } })).status).toBe(400);
      const cross = await actionsPOST(
        req("/api/console/actions", { body: { type: "submit", draftId: "DR-1040" }, cookie, headers: { origin: "https://evil.example" } }),
      );
      expect(cross.status).toBe(403);
    });
  });
});

/* ------------------------------------------------------- MongoDB specifics */

describe("MongoDB layout", () => {
  beforeAll(() => {
    delete process.env.CONSOLE_STORE;
    resetStoreChoice();
  });

  it("the audit collection is reachable only through insert and read", async () => {
    const c = await collections();
    expect(Object.keys(c.audit).sort()).toEqual(["insertMany", "list"]);
  });

  it("every collection has a TTL index on expiresAt, and audit has a unique (sandboxId, seq)", async () => {
    const db = await getDb();
    for (const name of ["sandboxes", "drafts", "published", "audit"]) {
      const idx = await db.collection(name).indexes();
      expect(idx.find((i) => i.key.expiresAt === 1)?.expireAfterSeconds, name).toBe(0);
    }
    const audit = await db.collection("audit").indexes();
    expect(audit.find((i) => i.name === "sandbox_seq_unique")?.unique).toBe(true);
  });

  it("has no update or delete code path for the audit log anywhere in the source", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f)) files.push(p);
      }
    };
    for (const d of ["app", "lib", "components"]) walk(join(process.cwd(), d));
    expect(files.length).toBeGreaterThan(40);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/audit\s*\.\s*(update|replace|delete|findOneAnd|bulkWrite|drop|splice|pop|shift|length\s*=)/i);
      expect(src, f).not.toMatch(/collection(<[^>]*>)?\(\s*["']audit["']\s*\)\s*\.\s*(update|replace|delete|findOneAnd|bulkWrite|drop)/i);
    }
  });
});
