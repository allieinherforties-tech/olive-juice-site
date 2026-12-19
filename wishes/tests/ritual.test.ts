import { describe, expect, it } from "vitest";
import {
  applyBurn,
  applySeal,
  BURN_NIGHTS,
  BURN_ORDER,
  catchUpCount,
  editedWishesWhileSealed,
  emptyState,
  keptWish,
  nextAction,
  waitingWishes,
  type RitualState,
} from "@/lib/ritual";
import { NIGHT_COUNT } from "@/lib/nights";

function sealedState(): RitualState {
  const base = emptyState();
  return applySeal(
    {
      ...base,
      wishes: Array.from({ length: NIGHT_COUNT }, (_, i) => ({
        ordinal: i + 1,
        content: `Wish ${i + 1}`,
        status: "writing" as const,
      })),
    },
    "2026-12-21T20:00:00Z",
  );
}

function burned(state: RitualState, count: number): RitualState {
  let next = state;
  for (let i = 0; i < count; i++) {
    next = applyBurn(next, waitingWishes(next)[0].ordinal);
  }
  return next;
}

describe("nextAction", () => {
  it("sends an empty participant to the writing desk", () => {
    expect(nextAction(emptyState(), 0)).toBe("write");
  });

  it("keeps the desk open until all thirteen are written", () => {
    const partial = {
      ...emptyState(),
      wishes: [{ ordinal: 1, content: "one", status: "writing" as const }],
    };
    expect(nextAction(partial, 5)).toBe("write");
  });

  it("holds a sealed bowl until the first fire lights (hard gate)", () => {
    // Before Dec 21's 8pm lighting, even a fully written and sealed bowl
    // shows the waiting state — nothing burns before the first fire.
    expect(nextAction(sealedState(), 0)).toBe("wait");
  });

  it("offers tonight's burn when on pace", () => {
    expect(nextAction(sealedState(), 1)).toBe("burn");
    // On pace = one burn per closed night.
    const fourBurns = burned(sealedState(), 4);
    expect(nextAction(fourBurns, 5)).toBe("burn");
  });

  it("routes to catch-up when behind the calendar", () => {
    const behind = burned(sealedState(), 1);
    expect(nextAction(behind, 3)).toBe("catch-up");
  });

  it("shows the missed-night state the moment the next night lights", () => {
    // Night 2's lighting closes night 1; an unburned night-1 wish settles
    // into catch-up and the bowl's counts reflect what burned and what
    // didn't — burned inside the still-open night-2 window.
    expect(nextAction(sealedState(), 2)).toBe("catch-up");
    expect(catchUpCount(sealedState(), 2)).toBe(1);
    const caught = burned(sealedState(), 1);
    expect(nextAction(caught, 2)).toBe("burn");
  });

  it("gates the reveal on twelve burns AND night thirteen", () => {
    const allBurned = burned(sealedState(), BURN_NIGHTS);
    expect(nextAction(allBurned, 12)).toBe("wait"); // burned out, date not arrived
    expect(nextAction(allBurned, 13)).toBe("reveal");
    const eleven = burned(sealedState(), BURN_NIGHTS - 1);
    expect(nextAction(eleven, 13)).toBe("catch-up"); // date arrived, burns outstanding
  });
});

describe("applyBurn", () => {
  it("drops the content in the same step the burn is recorded", () => {
    const state = sealedState();
    const first = waitingWishes(state)[0];
    const next = applyBurn(state, first.ordinal);
    const burnedWish = next.wishes.find((w) => w.ordinal === first.ordinal);
    expect(burnedWish?.status).toBe("burned");
    expect(burnedWish?.content).toBe("");
  });

  it("refuses to burn the same wish twice", () => {
    const state = sealedState();
    const first = waitingWishes(state)[0];
    const once = applyBurn(state, first.ordinal);
    expect(() => applyBurn(once, first.ordinal)).toThrow(/twice/);
  });

  it("refuses to burn a writing-status wish", () => {
    const state = emptyState();
    expect(() => applyBurn(state, 1)).toThrow();
  });
});

describe("burn order", () => {
  it("is a fixed permutation of ordinals 1–12 without the keeper", () => {
    expect([...BURN_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: BURN_NIGHTS }, (_, i) => i + 1),
    );
    expect(BURN_ORDER).not.toContain(NIGHT_COUNT); // 13 never burns
  });

  it("burns one wish per night in BURN_ORDER, not written order", () => {
    expect(BURN_ORDER).not.toEqual(BURN_ORDER.map((_, i) => i + 1)); // shuffled
    let state = sealedState();
    for (let i = 0; i < BURN_NIGHTS; i++) {
      state = applyBurn(state, waitingWishes(state)[0].ordinal);
      expect(state.burnedOrdinals).toEqual(BURN_ORDER.slice(0, i + 1));
    }
  });

  it("keeps the double-burn guard: nothing burns twice", () => {
    const state = burned(sealedState(), 1);
    expect(() => applyBurn(state, BURN_ORDER[0])).toThrow(/twice/);
  });
});

describe("catch-up", () => {
  it("queues the next waiting wish in the fixed burn order", () => {
    const behind = burned(sealedState(), 2);
    expect(waitingWishes(behind)[0].ordinal).toBe(BURN_ORDER[2]);
    // And the whole queue follows BURN_ORDER, not ascending ordinal.
    expect(waitingWishes(behind).map((w) => w.ordinal)).toEqual(
      BURN_ORDER.slice(2),
    );
  });

  it("counts nights behind", () => {
    const behind = burned(sealedState(), 1);
    expect(catchUpCount(behind, 4)).toBe(2); // nights 2 and 3 closed unburned
    expect(catchUpCount(sealedState(), 1)).toBe(0);
  });
  it("never queues the kept 13th wish for burning", () => {
    const twelveBurned = burned(sealedState(), BURN_NIGHTS);
    expect(waitingWishes(twelveBurned)).toEqual([]);
    expect(keptWish(twelveBurned)?.content).toBe("Wish 13");
  });
});

describe("sealing", () => {
  it("flips writing wishes to sealed exactly once", () => {
    const state = sealedState();
    expect(state.sealedAt).toBe("2026-12-21T20:00:00Z");
    expect(state.wishes.every((w) => w.status === "sealed")).toBe(true);
    // Re-sealing is a no-op.
    const again = applySeal(state, "2026-12-22T20:00:00Z");
    expect(again.sealedAt).toBe(state.sealedAt);
  });
});

describe("kept wish", () => {
  it("is the thirteenth", () => {
    expect(keptWish(sealedState())?.ordinal).toBe(NIGHT_COUNT);
  });
});

describe("editedWishesWhileSealed", () => {
  it("flags a genuine edit of sealed content", () => {
    const current = sealedState();
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 1 ? { ...w, content: "changed" } : w,
      ),
      burnedOrdinals: [],
    };
    expect(editedWishesWhileSealed(current, incoming)).toEqual([1]);
  });

  it("does not flag the burn that empties the wish in the same PUT", () => {
    // The client's burn PUT: ordinal 1's content dropped AND 1 in
    // burnedOrdinals — the transition, not an edit.
    const current = sealedState();
    const beforeBurn = applyBurn(current, 1);
    const incoming = {
      wishes: beforeBurn.wishes,
      burnedOrdinals: [1],
    };
    expect(editedWishesWhileSealed(current, incoming)).toEqual([]);
  });

  it("does not flag content the server already burned", () => {
    const current = applyBurn(sealedState(), 1); // server state: content null
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 1 ? { ...w, content: "" } : w,
      ),
      burnedOrdinals: [1],
    };
    expect(editedWishesWhileSealed(current, incoming)).toEqual([]);
  });
});
