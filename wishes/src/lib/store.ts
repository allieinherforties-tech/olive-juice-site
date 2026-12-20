"use client";

import { useCallback, useEffect, useState } from "react";
import { emptyState, type RitualState } from "./ritual";

/**
 * Persistence seam for the ritual state (D4's seam, wired for D3): the
 * implementation now talks to the server store, so wishes persist
 * server-side for logged-in participants. The D4 localStorage
 * implementation is gone — a device-local copy of wishes would violate
 * the spec's data-residency promises (deletion must remove every trace).
 */
export interface RitualStore {
  /** The stored ritual state, or null when none (new participant). */
  load(): Promise<RitualState | null>;
  /** Persist a transition (seal, burn, keep, or an edit while unsealed). */
  save(state: RitualState): Promise<void>;
  /** Remove everything (the one-tap deletion flow). */
  clear(): Promise<void>;
}

/**
 * The server-backed store. Auth rides the session cookie; the server
 * answers 401 when there is no valid session, which the page maps to the
 * magic-link fallback.
 */
export class ApiRitualStore implements RitualStore {
  async load(): Promise<RitualState | null> {
    const response = await fetch("/api/ritual", { cache: "no-store" });
    if (response.status === 401) return null; // no session: fallback screen
    if (!response.ok) {
      throw new Error(`ritual state load failed: ${response.status}`);
    }
    const body = (await response.json()) as { state: RitualState | null };
    return body.state;
  }

  /** Saves serialize on this chain. A burst of updates — the condensed
   *  catch-up landing k burns in one tick on Skip — must reach the
   *  server in order, or an earlier snapshot could overwrite a later
   *  one out-of-order. The chain swallows nothing the caller sees: the
   *  returned promise still rejects; only the chain's continuation is
   *  kept resolution-safe. */
  private saveChain: Promise<void> = Promise.resolve();

  async save(state: RitualState): Promise<void> {
    const run = this.saveChain.then(async () => {
      const response = await fetch("/api/ritual", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state }),
        cache: "no-store",
      });
      if (!response.ok) {
        // A failed save must not be swallowed: the UI stays on the error
        // path (networkFailDuringBurn copy) rather than pretending the
        // transition happened.
        throw new Error(`ritual state save failed: ${response.status}`);
      }
    });
    this.saveChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async clear(): Promise<void> {
    const response = await fetch("/api/ritual", {
      method: "DELETE",
      cache: "no-store",
    });
    if (!response.ok && response.status !== 401) {
      throw new Error(`ritual deletion failed: ${response.status}`);
    }
  }
}

/** Hook binding the store into React state. */
export function useRitualStore(store: RitualStore): {
  state: RitualState | null;
  ready: boolean;
  /** The last load failed for a non-auth reason (5xx or a dead network).
   *  Punch list item 3: this is a server problem, not a logged-out
   *  participant — the page must show the stuck screen with a retry,
   *  never the signup flow. `state === null` alone means 401. */
  loadFailed: boolean;
  /** Re-run the load (the stuck screen's retry control). */
  reload: () => void;
  /** The last save failed (network or 5xx): the ritual keeps its local
   *  state and the screen shows the network-failure line — nothing
   *  burned twice, and the next tap retries the save. */
  saveFailed: boolean;
  update: (next: RitualState) => void;
  reset: () => void;
} {
  const [state, setState] = useState<RitualState | null>(null);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The last save failed (network or 5xx). PR #68's flagged follow-up:
   *  the optimistic state stands, and the networkFailDuringBurn copy
   *  finally renders instead of the failure living only in the console. */
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    // Hydration-safe load: the server renders nothing; the client loads
    // the authenticated state after mount. A lazy useState initializer
    // would mismatch server and client HTML on first paint.
    let cancelled = false;
    store
      .load()
      .then((loaded) => {
        if (!cancelled) {
          setState(loaded);
          setLoadFailed(false);
          setReady(true);
        }
      })
      .catch((error: unknown) => {
        // Surfaced, not swallowed: a non-401 load failure must be visible
        // to the UI (the stuck screen), not read as "no session".
        console.error("Failed to load ritual state", error);
        if (!cancelled) {
          setLoadFailed(true);
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [store, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const update = useCallback(
    (next: RitualState) => {
      setState(next);
      // The next save attempt clears the flag optimistically; a failure
      // sets it again. The participant's last action always decides what
      // the notice says.
      setSaveFailed(false);
      store.save(next).catch((error: unknown) => {
        // The optimistic local state stands; the failure is surfaced for
        // the network-failure copy path rather than silently dropped.
        console.error("Failed to persist ritual state", error);
        setSaveFailed(true);
      });
    },
    [store],
  );

  const reset = useCallback(() => {
    store.clear().catch((error: unknown) => {
      console.error("Failed to clear ritual state", error);
    });
    setState(emptyState());
  }, [store]);

  return { state, ready, loadFailed, reload, saveFailed, update, reset };
}
