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

/** localStorage key for the newest unconfirmed save (namespaced like
 *  `wishes.nightAnchor`): closing the tab during the failure window must
 *  not lose the participant's action — on reopen the save resumes where
 *  it left off. Private mode and quota errors are best-effort: the
 *  in-memory pending ref still carries the save for the live session. */
const PENDING_SAVE_STORAGE_KEY = "wishes.pendingSave";

function persistPendingSave(state: RitualState | null): void {
  if (typeof window === "undefined") return;
  try {
    if (state === null) window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
    else window.localStorage.setItem(PENDING_SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Persistence is a safety net, not the save itself: in private mode
    // (or over quota) the in-memory ref still carries this session's
    // pending save, so there is nothing to surface.
  }
}

/** A stored snapshot must be a plausible RitualState before the hook
 *  trusts it — a corrupted or foreign entry is dropped, not rendered. */
function isRitualStateShape(value: unknown): value is RitualState {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.firstName === "string" &&
    Array.isArray(record.wishes) &&
    Array.isArray(record.burnedOrdinals) &&
    (record.sealedAt === null || typeof record.sealedAt === "string") &&
    (record.revealedOrdinal === null || typeof record.revealedOrdinal === "number") &&
    (record.cityKey === null || typeof record.cityKey === "string")
  );
}

function readPendingSave(): RitualState | null {
  if (typeof window === "undefined") return null;
  const drop = (): void => {
    try {
      window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
    } catch {
      // Nothing to do: the entry is unreadable anyway.
    }
  };
  try {
    const raw = window.localStorage.getItem(PENDING_SAVE_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isRitualStateShape(parsed)) return parsed;
    drop();
    return null;
  } catch {
    // Unreadable or unparseable: drop it rather than re-reading forever.
    drop();
    return null;
  }
}

/** The silent window a transient blip gets before the failure ever
 *  reaches the screen: quiet retries at ~2s, 7s, 15s, 30s — roughly half
 *  a minute of automatic recovery (plus reconnect) before the notice
 *  and its Retry control appear. */
const SILENT_RETRY_DELAYS_MS: readonly number[] = [2_000, 5_000, 8_000, 15_000];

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
  /** The last save failed AND its automatic recovery is spent (timed
   *  retries and reconnect alike): the ritual keeps its local state and
   *  the screen shows the short save-failure line with the Retry
   *  control. While the silent window is still running — a transient
   *  blip — nothing appears at all. */
  saveFailed: boolean;
  /** Set together with `saveFailed`: the automatic attempts exhausted,
   *  so the notice gains its Retry control — the decision hands to the
   *  participant, while a reconnect still retries on its own. Any
   *  landing save clears both. */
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
  /** The last save failed AND the silent recovery window is spent: the
   *  notice finally renders, with its Retry control. A transient blip
   *  never gets this far. */
  const [saveFailed, setSaveFailed] = useState(false);
  /** Set with `saveFailed`: the automatic attempts exhausted, so the
   *  notice gains its Retry control instead of the app retrying forever. */
  const [retryFailed, setRetryFailed] = useState(false);
  /** True while any save is unconfirmed: keeps the reconnect listener
   *  armed through the silent window, not just the visible notice. */
  const [hasPendingSave, setHasPendingSave] = useState(false);
  /** The newest state the server has not confirmed. Every retry sends
   *  THIS — never the older snapshot that happened to fail first — and a
   *  landing save nulls it. Mirrored into localStorage (wishes.pendingSave)
   *  so a tab closed mid-window resumes instead of losing the save. */
  const pendingRef = useRef<RitualState | null>(null);
  /** Monotonic save sequence: only the newest attempt may move the
   *  flags, so a stale failure can never re-light a notice a newer save
   *  already cleared. */
  const seqRef = useRef(0);
  /** A save is on the wire — retries must not stack on one. */
  const savingRef = useRef(false);
  /** How many silent backoff attempts are spent. Reset on success, on a
   *  fresh participant action, and on reconnect (a returning network is
   *  a fresh fact worth a fresh window). */
  const silentAttemptsRef = useRef(0);
  /** The scheduled quiet retry, if one is pending. */
  const silentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Stable indirection to the latest runSave: the backoff timer fires
   *  long after render, and the callback cannot close over itself. */
  const runSaveRef = useRef<(next: RitualState, kind: "user" | "retry") => void>(
    () => undefined,
  );

  const clearSilentTimer = useCallback((): void => {
    if (silentTimerRef.current !== null) {
      clearTimeout(silentTimerRef.current);
      silentTimerRef.current = null;
    }
  }, []);

  // A retry scheduled inside runSave must not fire after unmount.
  useEffect(() => clearSilentTimer, [clearSilentTimer]);

  /** One save attempt. A `user` save always runs (the participant's
   *  action must never be dropped; ApiRitualStore serializes the chain);
   *  a `retry` save skips while another request is in flight. */
  const runSave = useCallback(
    (next: RitualState, kind: "user" | "retry") => {
      if (kind === "retry" && savingRef.current) return;
      savingRef.current = true;
      const seq = ++seqRef.current;
      pendingRef.current = next;
      setHasPendingSave(true);
      persistPendingSave(next);
      store.save(next).then(
        () => {
          if (seqRef.current === seq) {
            pendingRef.current = null;
            setHasPendingSave(false);
            setSaveFailed(false);
            setRetryFailed(false);
            clearSilentTimer();
            silentAttemptsRef.current = 0;
            persistPendingSave(null);
          }
          savingRef.current = false;
        },
        (error: unknown) => {
          // Surfaced, not swallowed: the optimistic local state stands —
          // but a transient blip gets its silent window first. Only when
          // the quiet backoff is spent does the failure reach the screen.
          if (seqRef.current === seq) {
            console.error("Failed to persist ritual state", error);
            const attempt = silentAttemptsRef.current;
            silentAttemptsRef.current = attempt + 1;
            if (attempt < SILENT_RETRY_DELAYS_MS.length) {
              clearSilentTimer();
              silentTimerRef.current = setTimeout(() => {
                silentTimerRef.current = null;
                if (pendingRef.current && !savingRef.current) {
                  runSaveRef.current(pendingRef.current, "retry");
                }
              }, SILENT_RETRY_DELAYS_MS[attempt]);
            } else {
              setSaveFailed(true);
              setRetryFailed(true);
            }
          }
          savingRef.current = false;
        },
      );
    },
    [store, clearSilentTimer],
  );

  // Keep the indirection pointing at the latest runSave (stable per
  // store instance — it depends only on store and clearSilentTimer).
  useEffect(() => {
    runSaveRef.current = runSave;
  }, [runSave]);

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
          // Resume an unconfirmed save left by a previous session (the
          // tab closed during the failure window): it is newer than what
          // the server holds, and resending is an idempotent snapshot.
          if (!pendingRef.current) {
            const persisted = readPendingSave();
            if (persisted) pendingRef.current = persisted;
          }
          // "On load" self-heal: a pending save the server never took is
          // newer than what the server holds — push it up once the load
          // lands (covers reload() after the stuck screen). Silent like
          // every retry: the notice appears only if the window exhausts.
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
  // that, and the pending save goes up the moment it does. Armed while
  // any save is unconfirmed (the silent window included), and a
  // returning network is a fresh fact: the silent budget restarts.
  useEffect(() => {
    if (!hasPendingSave) return;
    const onOnline = (): void => {
      if (!pendingRef.current) return;
      clearSilentTimer();
      silentAttemptsRef.current = 0;
      runSave(pendingRef.current, "retry");
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [hasPendingSave, runSave, clearSilentTimer]);

  const update = useCallback(
    (next: RitualState) => {
      setState(next);
      // The participant's newest action speaks: the notice clears now,
      // and this save either lands (staying clear) or fails (the silent
      // window starts over). runSave's sequence guard keeps a stale
      // failure from re-lighting it afterwards.
      setSaveFailed(false);
      setRetryFailed(false);
      clearSilentTimer();
      silentAttemptsRef.current = 0;
      runSave(next, "user");
    },
    [runSave, clearSilentTimer],
  );

  const retrySave = useCallback(() => {
    const pending = pendingRef.current;
    if (pending) runSave(pending, "retry");
  }, [runSave]);

  const reset = useCallback(() => {
    store.clear().catch((error: unknown) => {
      console.error("Failed to clear ritual state", error);
    });
    // Deletion must leave nothing behind that a reload could resurrect:
    // drop the pending save from memory and from localStorage.
    pendingRef.current = null;
    setHasPendingSave(false);
    clearSilentTimer();
    silentAttemptsRef.current = 0;
    persistPendingSave(null);
    setState(emptyState());
  }, [store, clearSilentTimer]);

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
