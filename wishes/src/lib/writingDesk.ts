import { NIGHT_COUNT } from "./nights";

/**
 * The Writing Desk's state machine (OD-4, PR B): one slip at a time, with a
 * "show all" list view over the same thirteen slips. Pure input → output,
 * matching the ritual.ts convention, so the component stays presentational
 * and the advance rules stay unit-testable.
 */

/** The desk's view mode: a single slip, or the full thirteen-slip list. */
export type DeskView = "stepper" | "list";

/**
 * Where the desk starts. Live callers take the default (stepper, first
 * slip); the walkthrough pins a mid-stepper slip or the list view so the
 * recapture loop can reach every state.
 */
export type DeskInitialView =
  | { kind: "stepper"; slipIndex?: number }
  | { kind: "list" };

export interface DeskState {
  wishes: string[];
  /** 0-based index of the slip on screen while in the stepper view. */
  index: number;
  view: DeskView;
}

/** Thirteen slips, or the participant's sealed 13 — anything else starts empty. */
function normalizeWishes(initial: readonly string[]): string[] {
  return initial.length === NIGHT_COUNT ? [...initial] : Array(NIGHT_COUNT).fill("");
}

export function createDeskState(
  initial: readonly string[],
  initialView: DeskInitialView = { kind: "stepper" },
): DeskState {
  const wishes = normalizeWishes(initial);
  if (initialView.kind === "list") {
    return { wishes, index: 0, view: "list" };
  }
  const requested = initialView.slipIndex ?? 0;
  const index = Math.min(Math.max(requested, 0), NIGHT_COUNT - 1);
  return { wishes, index, view: "stepper" };
}

export function editWish(state: DeskState, slipIndex: number, value: string): DeskState {
  return {
    ...state,
    wishes: state.wishes.map((w, j) => (j === slipIndex ? value : w)),
  };
}

/** One slip forward, never past the keeper. */
export function advance(state: DeskState): DeskState {
  return { ...state, index: Math.min(state.index + 1, NIGHT_COUNT - 1) };
}

/** One slip back, never before the first. */
export function goBack(state: DeskState): DeskState {
  return { ...state, index: Math.max(state.index - 1, 0) };
}

/** Open the full list over the same slips; the stepper keeps its place. */
export function showList(state: DeskState): DeskState {
  return { ...state, view: "list" };
}

/** Back to one slip at a time, on the slip you were writing. */
export function showStepper(state: DeskState): DeskState {
  return { ...state, view: "stepper" };
}

/**
 * The unchanged completion gate: all thirteen slips carry something before
 * the fold arms. The seal itself stays the one atomic save.
 */
export function isComplete(wishes: readonly string[]): boolean {
  return wishes.length === NIGHT_COUNT && wishes.every((w) => w.trim().length > 0);
}

/** The visible slip counter — also each slip's accessible label. */
export function slipLabel(index: number): string {
  return `Wish ${index + 1} of ${NIGHT_COUNT}`;
}
