import "server-only";
import { cache } from "react";
import { INCIDENTS } from "@/data/incidents";
import { demoNow } from "@/lib/console/clock";
import { mergeIncidents } from "@/lib/console/merge";
import type { ConsoleState } from "@/lib/console/types";
import type { Incident } from "@/lib/types";
import { loadState } from "./sandbox";
import { currentSession, type Session } from "./session";
import { getStore, isMongoUnavailable, markMongoFailed, type StoreKind } from "./store";

export interface ConsoleContext {
  session: Session;
  state: ConsoleState;
  /** Demo clock for this sandbox. */
  now: string;
  expiresAt: Date;
  /** Seed plus everything published in this sandbox. */
  incidents: Incident[];
  /** "memory" when MongoDB is asleep and changes last for this server session only. */
  storeKind: StoreKind;
}

async function load(): Promise<ConsoleContext | null> {
  const session = await currentSession();
  if (!session) return null;
  const store = await getStore();
  const sb = await store.getSandbox(session.sandboxId, new Date());
  if (!sb) return null;
  const state = await loadState(session.sandboxId, session.role, store);
  if (!state) return null;
  return {
    session,
    state,
    now: demoNow(sb.clockStart),
    expiresAt: sb.expiresAt,
    incidents: mergeIncidents(INCIDENTS, state.published.incidents),
    storeKind: store.kind,
  };
}

/**
 * The signed-in visitor's sandbox, loaded once per request. Null when signed
 * out or expired. If MongoDB fails mid-request the page does not crash: the
 * store switches to memory and the visitor is asked to sign in again.
 */
export const getConsole = cache(async (): Promise<ConsoleContext | null> => {
  try {
    return await load();
  } catch (e) {
    if (!isMongoUnavailable(e)) throw e;
    markMongoFailed(e);
    return null;
  }
});

/** Which store new sign-ins will use, for the sign-in screen's note. */
export const getStoreKind = cache(async (): Promise<StoreKind> => (await getStore()).kind);
