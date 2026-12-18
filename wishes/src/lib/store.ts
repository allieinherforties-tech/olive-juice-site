"use client";

import { useCallback, useEffect, useState } from "react";
import { emptyState, type RitualState } from "./ritual";

/**
 * Persistence seam for the ritual state. D4 ships a local (device) store so
 * the full experience is testable before the Supabase data layer (D2) lands;
 * D2 swaps the implementation behind this interface without touching UI.
 */
export interface RitualStore {
  load(): RitualState | null;
  save(state: RitualState): void;
  clear(): void;
}

export class LocalStorageRitualStore implements RitualStore {
  constructor(private readonly key = "wishes-13/ritual-state") {}

  load(): RitualState | null {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as RitualState;
    } catch (error) {
      // Corrupt state must not silently reset the ritual — surface it.
      console.error("Failed to parse stored ritual state", error);
      return null;
    }
  }

  save(state: RitualState): void {
    window.localStorage.setItem(this.key, JSON.stringify(state));
  }

  clear(): void {
    window.localStorage.removeItem(this.key);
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
    // Hydration-safe load: the server renders nothing; the client loads the
    // stored state after mount. A lazy useState initializer would mismatch
    // server and client HTML on first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(store.load());
    setReady(true);
  }, [store]);

  const update = useCallback(
    (next: RitualState) => {
      store.save(next);
      setState(next);
    },
    [store],
  );

  const reset = useCallback(() => {
    store.clear();
    setState(emptyState());
  }, [store]);

  return { state, ready, update, reset };
}
