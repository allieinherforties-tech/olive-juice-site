// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRitualStore, type RitualStore } from "@/lib/store";
import { emptyState, type RitualState } from "@/lib/ritual";
import { ERRORS } from "@/lib/copy";

/**
 * The save-failure self-heal (todo_DX8OmAps) at the store seam: a failed
 * save must never strand its notice on screen. The hook retries the
 * pending save on its own — once on a short timer, again on load and on
 * reconnect — clears the notice when a save lands, and only then hands
 * the decision to the participant (the Retry control).
 */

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

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the save-failure notice self-heals", () => {
  it("a failed save alerts, and the automatic retry clears the notice when it lands", async () => {
    let failures = 1;
    const store = fakeStore(() => {
      if (failures-- > 0) throw new Error("network down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);

    // The failure lights the notice — and no Retry control yet: the
    // store's own retry is plan A.
    await screen.findByRole("alert");
    expect(
      screen.queryByRole("button", { name: ERRORS.retry }),
    ).toBeNull();

    // Five seconds in, the automatic retry lands and the notice clears.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(store.save).toHaveBeenCalledTimes(2);
  });

  it("an automatic retry that still fails arms the Retry control, and tapping it clears a recovered save", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("still down");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);
    await screen.findByRole("alert");

    // The retry runs and fails too: the participant gets the control.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: ERRORS.retry })).toBeTruthy();

    // No infinite loop: with the control armed, the app stops retrying
    // on its own.
    const callsAfterArm = store.save.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(store.save.mock.calls.length).toBe(callsAfterArm);

    // The participant taps Retry once the network is back: the notice
    // clears and the pending save lands.
    healthy = true;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: ERRORS.retry }));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(store.save).toHaveBeenCalledTimes(callsAfterArm + 1);
  });

  it("reconnecting retries the pending save on its own", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("offline");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);
    await screen.findByRole("alert");

    // The network returns (the browser fires `online`): the pending save
    // goes up without the participant touching anything.
    healthy = true;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(store.save).toHaveBeenCalledTimes(2);
  });

  it("a retry after the Retry control is armed still fires on reconnect", async () => {
    let healthy = false;
    const store = fakeStore(() => {
      if (!healthy) throw new Error("offline");
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAndEdit(store);
    await screen.findByRole("alert");

    // First the automatic retry fails and arms the control...
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.getByRole("button", { name: ERRORS.retry })).toBeTruthy();
    const callsAfterArm = store.save.mock.calls.length;

    // ...but a reconnect is a fresh fact: it retries the pending save,
    // and success clears both the notice and the control.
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
      // (no annotation needed — JSX return type is inferred)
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
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    // The retry timer's scheduling rides React's commit, which flushes
    // at act exit — advance in steps until the automatic retry (which
    // succeeds here) lands and the notice clears.
    for (let i = 0; i < 3 && screen.queryByRole("alert"); i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000);
      });
    }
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
