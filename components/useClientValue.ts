import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * A value that only the browser knows (the viewer's time zone, locale), with
 * `server` used for prerendering and hydration. Avoids a hydration mismatch
 * without an effect that sets state.
 */
export function useClientValue<T>(client: () => T, server: T): T {
  return useSyncExternalStore(subscribe, client, () => server);
}
