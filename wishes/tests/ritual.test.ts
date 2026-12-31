import { describe, expect, it } from "vitest";
import {
  applyBurn,
  applySeal,
  BURN_NIGHTS,
  BURN_ORDER,
  catchUpCount,
  catchUpSessionSize,
  editWindowOpen,
  emptyState,
  keptWish,
  nextAction,
  redactWishContent,
  rejectedBurns,
  rejectedSealedEdits,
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

  it("holds a sealed jar until the first fire lights (hard gate)", () => {
    // Before Dec 21's 8pm lighting, even a fully written and sealed jar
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
    // into catch-up and the jar's counts reflect what burned and what
    // didn't — burned inside the still-open night-2 window.
    expect(nextAction(sealedState(), 2)).toBe("catch-up");
    expect(catchUpCount(sealedState(), 2)).toBe(1);
    const caught = burned(sealedState(), 1);
    expect(nextAction(caught, 2)).toBe("burn");
  });

  it("gates the reveal on twelve burns AND night twelve (local Jan 1 8pm)", () => {
    const allBurned = burned(sealedState(), BURN_NIGHTS);
    // Allie's Dec 31 spec change: the keeper unlocks one night early —
    // night 12, local Jan 1 at 8pm — but the clock still gates it: night
    // 11 (before 8pm Jan 1) keeps the wait standing, and burn completion
    // stays necessary (a behind participant keeps the catch-up flow).
    expect(nextAction(allBurned, 11)).toBe("wait"); // burned out, 8pm Jan 1 not arrived
    expect(nextAction(allBurned, 12)).toBe("reveal");
    expect(nextAction(allBurned, 13)).toBe("reveal");
    const eleven = burned(sealedState(), BURN_NIGHTS - 1);
    expect(nextAction(eleven, 13)).toBe("catch-up"); // burns outstanding, any night
  });
});

describe("catchUpSessionSize (the condensed catch-up's frozen k)", () => {
  // Allie's rule: if the screen asks for taps, it says how many, and the
  // number is the taps the flow actually offers. The session size is read
  // from the state the session OPENS on — k = nights closed without their
  // fire, never tonight's own wish, bounded by the burnable pile.
  it("is 1 when one night closed unburned", () => {
    expect(catchUpSessionSize(sealedState(), 2)).toBe(1);
  });

  it("is k for k missed nights — the taps promised are the taps offered", () => {
    for (const k of [2, 3, 4]) {
      // Night k+1 with zero burns: nights 1..k all closed without a fire.
      expect(catchUpSessionSize(sealedState(), k + 1)).toBe(k);
    }
    // Mid-catch-up: two burns landed, night 5 still lit — two owed.
    const twoBurns = burned(sealedState(), 2);
    expect(catchUpSessionSize(twoBurns, 5)).toBe(2);
  });

  it("never counts tonight's own wish in the sequence", () => {
    // On pace (night 5, four burns): nothing is owed — the nightly owns
    // tonight, and a catch-up session never opens.
    const onPace = burned(sealedState(), 4);
    expect(catchUpCount(onPace, 5)).toBe(0);
    expect(nextAction(onPace, 5)).toBe("burn");
  });

  it("is bounded by the burnable pile when the jar is nearly empty", () => {
    // Eleven burns done, night 13 arrived: one wish owed, one left.
    const eleven = burned(sealedState(), BURN_NIGHTS - 1);
    expect(catchUpSessionSize(eleven, 13)).toBe(1);
  });
});

describe("rejectedBurns (the server-side over-burn guard)", () => {
  // The server must refuse what the UI never offers: a crafted PUT cannot
  // burn ahead of the calendar, past the twelve burnable wishes, or the
  // keeper (ordinal 13) at all. maxTotalBurns is the nights that have
  // closed (night − 1) in production; the staging time machine passes
  // BURN_NIGHTS to stand the calendar clause down (the range and cap
  // clauses still hold there).
  it("accepts exactly the k owed burns for k missed nights", () => {
    for (const k of [2, 3, 4]) {
      const ordinals = waitingWishes(sealedState())
        .slice(0, k)
        .map((w) => w.ordinal);
      expect(rejectedBurns(sealedState(), ordinals, k)).toBe(false);
    }
  });

  it("refuses to burn more wishes than nights have closed", () => {
    // Night 2 owes one burn; a PUT claiming three is refused.
    expect(rejectedBurns(sealedState(), [7, 3, 11], 1)).toBe(true);
    // Night 5 owes four; five is refused.
    const five = waitingWishes(sealedState()).slice(0, 5).map((w) => w.ordinal);
    expect(rejectedBurns(sealedState(), five, 4)).toBe(true);
  });

  it("refuses the keeper (ordinal 13) even in a crafted PUT", () => {
    expect(rejectedBurns(sealedState(), [13], BURN_NIGHTS)).toBe(true);
    // Mixed with legitimate burns, still refused.
    expect(rejectedBurns(sealedState(), [7, 13], BURN_NIGHTS)).toBe(true);
  });

  it("refuses burns past the twelve burnable wishes", () => {
    const twelve = waitingWishes(sealedState()).map((w) => w.ordinal);
    expect(twelve).toHaveLength(BURN_NIGHTS);
    expect(rejectedBurns(sealedState(), twelve, BURN_NIGHTS)).toBe(false);
    // A thirteenth ordinal (the keeper again, or any junk) over the cap.
    expect(rejectedBurns(sealedState(), [...twelve, 13], BURN_NIGHTS)).toBe(true);
  });

  it("ignores already-burned ordinals (idempotent replay) without refusing the new ones", () => {
    const oneBurn = burned(sealedState(), 1);
    // Night 3, one burn done: one more owed (total 2 = night − 1). The
    // replayed ordinal is not a new burn, so the PUT is accepted.
    const replay = [
      oneBurn.burnedOrdinals[0],
      ...waitingWishes(oneBurn).slice(0, 1).map((w) => w.ordinal),
    ];
    expect(rejectedBurns(oneBurn, replay, 2)).toBe(false);
    // One more than owed is refused even with the replay mixed in.
    const overByOne = [
      oneBurn.burnedOrdinals[0],
      ...waitingWishes(oneBurn).slice(0, 2).map((w) => w.ordinal),
    ];
    expect(rejectedBurns(oneBurn, overByOne, 2)).toBe(true);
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

describe("editWindowOpen (Allie's Dec 21 edit window)", () => {
  it("stands while the jar is sealed with zero burns", () => {
    expect(editWindowOpen(sealedState())).toBe(true);
  });

  it("closes the moment the Night 1 burn is recorded", () => {
    // The first burn IS Night 1's ceremony completing — one record, and
    // the window shuts for every slip at once.
    expect(editWindowOpen(applyBurn(sealedState(), BURN_ORDER[0]))).toBe(
      false,
    );
  });

  it("never stands for an unsealed jar (the desk owns that phase)", () => {
    expect(editWindowOpen(emptyState())).toBe(false);
  });
});

describe("rejectedSealedEdits", () => {
  it("allows a genuine edit while the window is open", () => {
    const current = sealedState();
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 1 ? { ...w, content: "changed" } : w,
      ),
      burnedOrdinals: [],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });

  it("flags a genuine edit once the window is closed", () => {
    const current = applyBurn(sealedState(), BURN_ORDER[0]);
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 2 ? { ...w, content: "changed" } : w,
      ),
      burnedOrdinals: [...current.burnedOrdinals],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([2]);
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
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });

  it("does not flag content the server already burned", () => {
    const current = applyBurn(sealedState(), 1); // server state: content null
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 1 ? { ...w, content: "" } : w,
      ),
      burnedOrdinals: [1],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });

  it("refuses edits to an already-burned slip even inside the window", () => {
    // Belt and suspenders: within the window nothing is burned, so this
    // state is unreachable from the store — it models a crafted request
    // against an inconsistent snapshot (Allie's rule: a burned slip is
    // never editable, no matter what else is true).
    const inconsistent: RitualState = {
      ...sealedState(),
      wishes: sealedState().wishes.map((w) =>
        w.ordinal === 13 ? { ...w, status: "burned" as const } : w,
      ),
    };
    const incoming = {
      wishes: inconsistent.wishes.map((w) =>
        w.ordinal === 13 ? { ...w, content: "resurrected" } : w,
      ),
      burnedOrdinals: [],
    };
    expect(rejectedSealedEdits(inconsistent, incoming)).toEqual([13]);
  });
});

describe("redactWishContent (seal redaction, Allie's Dec 24 report)", () => {
  // Once the jar seals, a slip's words never travel to the client: the
  // beginning email holds her copy, and the app itself shows nothing —
  // not even in the network tab. The one exception is the keeper, whose
  // text returns only once the reveal is open.
  it("redacts a sealed, unburned slip to the empty string — reveal flag or not", () => {
    // Three burns done: nothing sealed is readable, and the reveal flag
    // cannot change that — the exemption is the keeper's alone.
    expect(
      redactWishContent({ ordinal: 4, content: "Wish 4", status: "sealed" }, 3),
    ).toBe("");
    expect(
      redactWishContent({ ordinal: 4, content: "Wish 4", status: "sealed" }, 3, true),
    ).toBe("");
  });

  it("keeps a burned slot empty (the burn nulled it server-side)", () => {
    expect(
      redactWishContent({ ordinal: 7, content: null, status: "burned" }, 3),
    ).toBe("");
  });

  it("redacts the keeper until the twelve burns are done, then serves it in full", () => {
    const keeper = { ordinal: NIGHT_COUNT, content: "Wish 13", status: "sealed" as const };
    expect(redactWishContent(keeper, BURN_NIGHTS - 1, true)).toBe("");
    expect(redactWishContent(keeper, BURN_NIGHTS, true)).toBe("Wish 13");
    // The calendar gate can hold it closed even at twelve burns.
    expect(redactWishContent(keeper, BURN_NIGHTS, false)).toBe("");
  });

  it("never touches a writing-status wish — the desk survives a reload", () => {
    expect(
      redactWishContent({ ordinal: 1, content: "Draft", status: "writing" }, 0),
    ).toBe("Draft");
  });
});

describe("rejectedSealedEdits: the redaction echo (Dec 24)", () => {
  it("accepts an EMPTY content for a sealed slip once the window is closed — the redacted GET mirrored back, not an edit", () => {
    const current = applyBurn(sealedState(), BURN_ORDER[0]);
    const incoming = {
      wishes: current.wishes.map((w) => ({ ...w, content: "" })),
      burnedOrdinals: [...current.burnedOrdinals],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });

  it("accepts an empty echo within the window too", () => {
    const current = sealedState();
    const incoming = {
      wishes: current.wishes.map((w) => ({ ...w, content: "" })),
      burnedOrdinals: [],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });

  it("still rejects a non-empty difference on sealed content after the window", () => {
    const current = applyBurn(sealedState(), BURN_ORDER[0]);
    const incoming = {
      wishes: current.wishes.map((w) =>
        w.ordinal === 2 ? { ...w, content: "changed" } : w,
      ),
      burnedOrdinals: [...current.burnedOrdinals],
    };
    // The echo rule covers only the empty mirror: a full-content rewrite
    // of a sealed slip stays a 409.
    expect(rejectedSealedEdits(current, incoming)).toEqual([2]);
  });

  it("accepts a full-content PUT that matches the server truth (a pre-redaction client)", () => {
    const current = applyBurn(sealedState(), BURN_ORDER[0]);
    const incoming = {
      wishes: current.wishes.map((w) => ({ ...w, content: w.content })),
      burnedOrdinals: [...current.burnedOrdinals],
    };
    expect(rejectedSealedEdits(current, incoming)).toEqual([]);
  });
});
