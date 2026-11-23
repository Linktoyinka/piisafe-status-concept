import { vi } from "vitest";
import { INCIDENTS } from "@/data/incidents";
import type { ConsoleState } from "@/lib/console/types";
import { WorkflowError, reduce, type Action } from "@/lib/console/workflow";

export const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() };

/**
 * Stands in for POST /api/console/actions by running the real workflow
 * reducer, so component tests exercise the same rules the server enforces.
 */
export function fakeServer(initial: ConsoleState, now = "2026-11-23T13:45:00Z") {
  let state = initial;
  const calls: Action[] = [];
  const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
    const action = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Action;
    calls.push(action);
    try {
      const r = reduce(state, action, now, INCIDENTS);
      state = r.state;
      return Promise.resolve(Response.json({ ok: true, draftId: r.draftId ?? null, incidentId: r.incidentId ?? null }));
    } catch (e) {
      if (!(e instanceof WorkflowError)) throw e;
      const status = e.code === "forbidden" ? 403 : 422;
      return Promise.resolve(Response.json({ error: { code: e.code, message: e.message, fields: e.fields } }, { status }));
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock, state: () => state };
}
