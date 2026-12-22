"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
        // path (the save-failure notice) rather than pretending the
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
   *  state and the screen shows the short save-failure line. The store
   *  retries on its own — timed, on load, and on reconnect — and clears
   *  the line the moment a save lands. */
  saveFailed: boolean;
  /** An automatic retry already ran and failed too: the notice has
   *  earned its Retry control — the decision hands to the participant,
   *  while a reconnect keeps retrying on its own. Any landing save
   *  clears it. */
  retryFailed: boolean;
  /** Re-run the pending save by hand (the notice's Retry control). */
  retrySave: () => void;
  update: (next: RitualState) => void;
  reset: () => void;
} {
  const [state, setState] = useState<RitualState | null>(null);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The last save failed (network or 5xx). PR #68's flagged follow-up:
   *  the optimistic state stands, and the save-failure line finally
   *  renders instead of the failure living only in the console. */
  const [saveFailed, setSaveFailed] = useState(false);
  /** An automatic retry failed too: the notice gains its Retry control
   *  instead of the app retrying forever. */
  const [retryFailed, setRetryFailed] = useState(false);
  /** The newest state the server has not confirmed. Every retry sends
   *  THIS — never the older snapshot that happened to fail first — and a
   *  landing save nulls it. */
  const pendingRef = useRef<RitualState | null>(null);
  /** Monotonic save sequence: only the newest attempt may move the
   *  flags, so a stale failure can never re-light a notice a newer save
   *  already cleared. */
  const seqRef = useRef(0);
  /** A save is on the wire — retries must not stack on one. */
  const savingRef = useRef(false);

  /** One save attempt. A `user` save always runs (the participant's
   *  action must never be dropped; ApiRitualStore serializes the chain);
   *  a `retry` save skips while another request is in flight. */
  const runSave = useCallback(
    (next: RitualState, kind: "user" | "retry") => {
      if (kind === "retry" && savingRef.current) return;
      savingRef.current = true;
      const seq = ++seqRef.current;
      pendingRef.current = next;
      store.save(next).then(
        () => {
          if (seqRef.current === seq) {
            pendingRef.current = null;
            setSaveFailed(false);
            setRetryFailed(false);
          }
          savingRef.current = false;
        },
        (error: unknown) => {
          // Surfaced, not swallowed: the optimistic local state stands
          // and the failure lights the save-failure notice.
          if (seqRef.current === seq) {
            console.error("Failed to persist ritual state", error);
            setSaveFailed(true);
            if (kind === "retry") setRetryFailed(true);
          }
          savingRef.current = false;
        },
      );
    },
    [store],
  );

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
          // "On load" self-heal: a pending save the server never took is
          // newer than what the server holds — push it up once the load
          // lands (covers reload() after the stuck screen).
          if (pendingRef.current) runSave(pendingRef.current, "retry");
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
  }, [store, attempt, runSave]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // Reconnect self-heal: the classic cause of a failed save is the
  // network leaving and coming back — the browser announces exactly
  // that, and the pending save goes up the moment it does.
  useEffect(() => {
    if (!saveFailed) return;
    const onOnline = (): void => {
      if (pendingRef.current) runSave(pendingRef.current, "retry");
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [saveFailed, runSave]);

  // Timed self-heal: one quiet automatic retry shortly after a failure.
  // If it also fails, stop looping — the notice gains its Retry control
  // and the participant decides (reconnects still retry on their own).
  useEffect(() => {
    if (!saveFailed || retryFailed) return;
    const timer = setTimeout(() => {
      if (pendingRef.current) runSave(pendingRef.current, "retry");
    }, 5000);
    return () => clearTimeout(timer);
  }, [saveFailed, retryFailed, runSave]);

  const update = useCallback(
    (next: RitualState) => {
      setState(next);
      // The participant's newest action speaks: the notice clears now,
      // and this save either lands (staying clear) or fails (the flag
      // returns). runSave's sequence guard keeps a stale failure from
      // re-lighting it afterwards.
      setSaveFailed(false);
      setRetryFailed(false);
      runSave(next, "user");
    },
    [runSave],
  );

  const retrySave = useCallback(() => {
    const pending = pendingRef.current;
    if (pending) runSave(pending, "retry");
  }, [runSave]);

  const reset = useCallback(() => {
    store.clear().catch((error: unknown) => {
      console.error("Failed to clear ritual state", error);
    });
    setState(emptyState());
  }, [store]);

  return {
    state,
    ready,
    loadFailed,
    reload,
    saveFailed,
    retryFailed,
    retrySave,
    update,
    reset,
  };
}
