/**
 * The burn state machine: pick → strike → folded → burning → smoke → star.
 *
 * Allie's corrected order (Dec 19, rework round: "I was wrong about the
 * order. Pick a wish. Strike sequence."): the participant chooses a wish
 * first — the match waits, unlit, beside the matchbox — and the strike
 * plays for the wish they chose, flowing into the burn as one gesture.
 * `pick` waits for the participant (no timer); every other phase advances
 * on the clock. `star` is terminal — there is no replay path, by product
 * rule: a burned wish is never shown again, so the animation can never
 * run backward or repeat.
 */

export type BurnPhase = "pick" | "strike" | "folded" | "burning" | "smoke" | "star";

/** Phase durations in ms. `pick` has none: it ends when the participant
 *  taps a wish, never on the clock. The whole arc lands under a minute. */
export const PHASE_MS: Record<Exclude<BurnPhase, "pick">, number> = {
  strike: 3200,
  folded: 1500,
  burning: 4500,
  smoke: 3500,
  star: 2000,
};

export function initialBurnPhase(): BurnPhase {
  return "pick";
}

/** Advance one phase. `star` is terminal: advancing past it returns `star`.
 *  From `pick` this is the pick event's transition — callers drive it with
 *  the participant's tap, not a timer. */
export function advanceBurnPhase(phase: BurnPhase): BurnPhase {
  switch (phase) {
    case "pick":
      return "strike";
    case "strike":
      return "folded";
    case "folded":
      return "burning";
    case "burning":
      return "smoke";
    case "smoke":
      return "star";
    case "star":
      return "star"; // terminal — no replay
  }
}

/** The machine's one waiting phase: the jar is armed from arrival and the
 *  clock holds until the participant picks. */
export function isPickPhase(phase: BurnPhase): boolean {
  return phase === "pick";
}

export function isBurnTerminal(phase: BurnPhase): boolean {
  return phase === "star";
}

/** Total ms from strike to settled star (the pick adds none). */
export function totalBurnMs(): number {
  return PHASE_MS.strike + PHASE_MS.folded + PHASE_MS.burning + PHASE_MS.smoke + PHASE_MS.star;
}
