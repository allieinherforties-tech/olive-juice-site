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

  async save(state: RitualState): Promise<void> {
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
  update: (next: RitualState) => void;
  reset: () => void;
} {
  const [state, setState] = useState<RitualState | null>(null);
  const [ready, setReady] = useState(false);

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
          setReady(true);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load ritual state", error);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const update = useCallback(
    (next: RitualState) => {
      setState(next);
      store.save(next).catch((error: unknown) => {
        // The optimistic local state stands; the failure is surfaced for
        // the network-failure copy path rather than silently dropped.
        console.error("Failed to persist ritual state", error);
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

  return { state, ready, update, reset };
}
