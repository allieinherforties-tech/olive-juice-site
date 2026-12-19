import { describe, expect, it } from "vitest";
import { NIGHT_COUNT } from "@/lib/nights";
import {
  advance,
  createDeskState,
  editWish,
  goBack,
  isComplete,
  showList,
  showStepper,
  slipLabel,
} from "@/lib/writingDesk";

/** Thirteen non-empty wishes, "w3" style — easy to track through edits. */
const full = Array.from({ length: NIGHT_COUNT }, (_, i) => `w${i + 1}`);

describe("createDeskState", () => {
  it("starts on the first slip of the stepper", () => {
    const state = createDeskState([]);
    expect(state).toEqual({ wishes: Array(NIGHT_COUNT).fill(""), index: 0, view: "stepper" });
  });

  it("keeps a full set of thirteen initial wishes", () => {
    expect(createDeskState(full).wishes).toEqual(full);
  });

  it("starts empty unless exactly thirteen slips arrive", () => {
    // A partial draft can never exist (the seal is the one save), so a
    // short or long initial is treated as no wishes at all.
    expect(createDeskState(["w1", "w2"]).wishes).toEqual(Array(NIGHT_COUNT).fill(""));
    expect(createDeskState([...full, "extra"]).wishes).toEqual(Array(NIGHT_COUNT).fill(""));
  });

  it("pins a mid-stepper slip and clamps out-of-range indexes", () => {
    expect(createDeskState([], { kind: "stepper", slipIndex: 6 }).index).toBe(6);
    expect(createDeskState([], { kind: "stepper", slipIndex: 99 }).index).toBe(NIGHT_COUNT - 1);
    expect(createDeskState([], { kind: "stepper", slipIndex: -3 }).index).toBe(0);
  });

  it("pins the list view", () => {
    expect(createDeskState(full, { kind: "list" }).view).toBe("list");
  });
});

describe("editing and moving", () => {
  it("edits exactly one slip and leaves the rest untouched", () => {
    const state = createDeskState(full);
    const next = editWish(state, 2, "rewritten");
    expect(next.wishes[2]).toBe("rewritten");
    expect(next.wishes.filter((w, i) => i !== 2)).toEqual(full.filter((_, i) => i !== 2));
    // Pure: the input state is not mutated.
    expect(state.wishes[2]).toBe("w3");
  });

  it("advances one slip at a time and never past the keeper", () => {
    let state = createDeskState([]);
    state = advance(state);
    expect(state.index).toBe(1);
    for (let i = 0; i < 50; i += 1) state = advance(state);
    expect(state.index).toBe(NIGHT_COUNT - 1);
  });

  it("goes back one slip at a time and never before the first", () => {
    let state = createDeskState([], { kind: "stepper", slipIndex: 5 });
    state = goBack(state);
    expect(state.index).toBe(4);
    for (let i = 0; i < 50; i += 1) state = goBack(state);
    expect(state.index).toBe(0);
  });
});

describe("the list toggle", () => {
  it("opens the list and returns to the slip you were writing", () => {
    const stepping = createDeskState([], { kind: "stepper", slipIndex: 4 });
    const list = showList(stepping);
    expect(list.view).toBe("list");
    expect(list.wishes).toBe(stepping.wishes);

    const back = showStepper(list);
    expect(back.view).toBe("stepper");
    expect(back.index).toBe(4);
  });
});

describe("the completion gate", () => {
  it("needs all thirteen slips trim-nonempty", () => {
    expect(isComplete(full)).toBe(true);
    const whitespaceKeeper = [...full.slice(0, 12), "   "];
    expect(isComplete(whitespaceKeeper)).toBe(false);
    const missingOne = [...full.slice(1)];
    expect(isComplete(missingOne)).toBe(false);
  });

  it("counts whitespace-only slips as empty", () => {
    const state = createDeskState(full.map((w) => `  ${w}  `));
    expect(isComplete(state.wishes)).toBe(true);
  });
});

describe("slipLabel", () => {
  it("counts from one and names the full count", () => {
    expect(slipLabel(0)).toBe("Wish 1 of 13");
    expect(slipLabel(6)).toBe("Wish 7 of 13");
    expect(slipLabel(NIGHT_COUNT - 1)).toBe("Wish 13 of 13");
  });
});
