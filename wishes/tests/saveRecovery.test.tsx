// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRitualStore, type RitualStore } from "@/lib/store";
import { emptyState, type RitualState } from "@/lib/ritual";
import { ERRORS } from "@/lib/copy";

/**
 * The save-failure self-heal (todo_DX8OmAps, hardened in todo_9opQqTMS):
 * a failed save must never strand its notice on screen — and a transient
 * blip must never show one at all. The hook retries the pending save in
 * a silent backoff window (~2s/7s/15s/30s, plus reconnect and load) and
 * only lights the notice — with its Retry control — once the automatic
 * attempts are spent. The newest unconfirmed state is mirrored into
 * localStorage, so a tab closed mid-window resumes instead of losing
 * the save.
 */

/** The persisted-pending key (pinned here so an accidental rename fails
 *  a test rather than silently orphaning saved work). */
const PENDING_KEY = "wishes.pendingSave";

/** The minimum hook surface the tests observe. */
function Harness({ store }: { store: RitualStore }) {
  const { state, ready, saveFailed, retryFailed, retrySave, update } =
    useRitualStore(store);
  if (!ready) return null;
  return (
    <div>
      <p data-testid="name">{state?.firstName ?? "none"}</p>
      <button
        type="button"
        onClick={() =>
          update({ ...emptyState(), firstName: `saved-${Date.now()}` })
        }
      >
        edit
      </button>
      {saveFailed ? <p role="alert">{ERRORS.saveRetry}</p> : null}
      {retryFailed ? (
        <button type="button" onClick={retrySave}>
          {ERRORS.retry}
        </button>
      ) : null}
    </div>
  );
}

/** A typed faithful fake of the persistence seam. The save hook is a
 *  sync callback (it throws or returns); the mock wraps it in a promise
 *  like the real store does. */
function fakeStore(saveImpl?: () => void): RitualStore & {
  save: ReturnType<typeof vi.fn>;
  load: ReturnType<typeof vi.fn>;
} {
  return {
    load: vi.fn(async () => null),
    save: vi.fn(async () => {
      if (saveImpl) await saveImpl();
    }),
    clear: vi.fn(async () => undefined),
  };
}

async function renderAndEdit(store: RitualStore): Promise<void> {
  render(<Harness store={store} />);
  await screen.findByTestId("name");
  fireEvent.click(screen.getByRole("button", { name: "edit" }));
}

/** Advance the (fake) clock until the pending save count reaches
 *  `expected` — the silent backoff schedule spans ~30s, so a single
 *  fixed advance would bake in when the first failure happened. */
async function advanceUntilSaveCount(
  store: RitualStore & { save: ReturnType<typeof vi.fn> },
  expected: number,
  budgetMs = 60_000,
): Promise<void> {
  let remaining = budgetMs;
  while (store.save.mock.calls.length < expected && remaining > 0) {
    const step = Math.min(5_000, remaining);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(step);
    });
    remaining -= step;
  }
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("the silent save-failure window", () => {
  it("a transient failure never alerts: the quiet retry lands and clears everything silently", async () => {
    let failures = 1;
    const store = fakeStore(() => {
      if (failures-- > 0) throw new Error("network down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // First failure: nothing on screen — the recovery is automatic.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.queryByRole("button", { name: ERRORS.retry }),
    ).toBeNull();
    // The unconfirmed state is persisted against a tab close.
    expect(window.localStorage.getItem(PENDING_KEY)).toContain("saved-");

    // The backoff retry (first at ~2s) lands: still no alert, ever.
    await advanceUntilSaveCount(store, 2);
    expect(store.save).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    // A confirmed save clears the persisted copy.
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("the alert and Retry control appear only after the silent attempts are spent, and stay honest", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("still down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // Mid-window (three of the four quiet retries already failed):
    // still silent — no notice, no control.
    await advanceUntilSaveCount(store, 4);
    expect(store.save).toHaveBeenCalledTimes(4);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.queryByRole("button", { name: ERRORS.retry }),
    ).toBeNull();

    // The last automatic attempt fails: now the participant is told,
    // with the manual Retry control alongside the notice.
    await advanceUntilSaveCount(store, 5);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: ERRORS.retry })).toBeTruthy();

    // No infinite loop: with the control armed, the app stops retrying
    // on its own.
    const callsAfterArm = store.save.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(store.save).toHaveBeenCalledTimes(callsAfterArm);

    // The participant taps Retry once the network is back: the notice
    // clears and the pending save lands.
    healthy = true;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: ERRORS.retry }));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(store.save).toHaveBeenCalledTimes(callsAfterArm + 1);
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("a reconnect retries the pending save on its own — silently, mid-window", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("offline");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // Still inside the silent window when the network returns: the
    // browser fires `online`, the pending save goes up without the
    // participant touching anything, and no alert ever appears.
    expect(screen.queryByRole("alert")).toBeNull();
    healthy = true;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("after exhaustion a reconnect is a fresh fact: it retries, and success clears notice and control", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("offline");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // Spend the whole silent window: the notice and control appear.
    await advanceUntilSaveCount(store, 5);
    expect(screen.getByRole("alert")).toBeTruthy();
    const callsAfterArm = store.save.mock.calls.length;

    // The network returns: a fresh silent budget, a fresh attempt —
    // and a landing save clears both the notice and the control.
    healthy = true;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(
      screen.queryByRole("button", { name: ERRORS.retry }),
    ).toBeNull();
    expect(store.save).toHaveBeenCalledTimes(callsAfterArm + 1);
  });

  it("a landing save always carries the newest local state, never a stale snapshot", async () => {
    let failures = 2;
    let editCount = 0;
    const store = fakeStore(() => {
      if (failures-- > 0) throw new Error("network down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    function Harness() {
      const { state, ready, saveFailed, update } = useRitualStore(store);
      if (!ready) return null as never;
      return (
        <div>
          <p data-testid="name">{state?.firstName ?? "none"}</p>
          <button
            type="button"
            onClick={() => update({ ...emptyState(), firstName: `edit-${++editCount}` })}
          >
            edit
          </button>
          {saveFailed ? <p role="alert">{ERRORS.saveRetry}</p> : null}
        </div>
      );
    }
    render(<Harness />);
    await screen.findByTestId("name");

    // First save fails; a second edit follows before the retry fires.
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    expect(screen.queryByRole("alert")).toBeNull(); // still in the silent window
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    await advanceUntilSaveCount(store, 3);

    expect(screen.queryByRole("alert")).toBeNull();

    // The retried save carries the LATEST state — edit-2 — and no save
    // after the first ever re-sends the stale edit-1 snapshot.
    const bodies = store.save.mock.calls.map(
      ([state]) => (state as RitualState).firstName,
    );
    expect(bodies[0]).toBe("edit-1");
    expect(bodies[bodies.length - 1]).toBe("edit-2");
    expect(bodies.slice(1)).not.toContain("edit-1");
  });
});

describe("the persisted pending save", () => {
  it("resumes on reopen: a fresh store instance sends the saved state after load, silently", async () => {
    const pendingState: RitualState = { ...emptyState(), firstName: "persisted" };
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(pendingState));

    const store = fakeStore();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Harness store={store} />);

    // After the load completes, the pending save is resumed without the
    // participant touching anything — and without an alert.
    await waitFor(() => expect(store.save).toHaveBeenCalledTimes(1));
    expect(store.save.mock.calls[0][0]).toEqual(pendingState);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    // The confirmed save clears the persisted copy.
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("a corrupted persisted entry is dropped, not rendered or sent", async () => {
    window.localStorage.setItem(PENDING_KEY, "{not json");
    const store = fakeStore();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Harness store={store} />);
    await screen.findByTestId("name");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(store.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("a failed persist (private mode) never breaks the save itself", async () => {
    const setItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key === PENDING_KEY) throw new Error("quota");
      setItem(key, value);
    });

    const store = fakeStore();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // The save ran, landed, and cleared the notice path as usual.
    await waitFor(() => expect(store.save).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("deletion removes the persisted copy so a reload cannot resurrect it", async () => {
    let failures = 1;
    const store = fakeStore(() => {
      if (failures-- > 0) throw new Error("network down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    function DeletableHarness() {
      const { state, ready, reset, update } = useRitualStore(store);
      if (!ready) return null as never;
      return (
        <div>
          <p data-testid="name">{state?.firstName ?? "none"}</p>
          <button type="button" onClick={() => update({ ...emptyState(), firstName: "doomed" })}>
            edit
          </button>
          <button type="button" onClick={reset}>
            delete
          </button>
        </div>
      );
    }
    render(<DeletableHarness />);
    await screen.findByTestId("name");
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    expect(window.localStorage.getItem(PENDING_KEY)).toContain("doomed");

    fireEvent.click(screen.getByRole("button", { name: "delete" }));
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });
});
