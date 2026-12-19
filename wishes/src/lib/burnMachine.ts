/**
 * The burn state machine: strike → pick → folded → burning → smoke → star.
 *
 * The strike is the opening act, standalone (Allie, Dec 19: "The point is
 * the spark. Show the spark. Then have the user pick a wish. Then show that
 * wish burn."): the match drifts to the box on the sill and bursts into
 * sparks on its own — no hands — and only then does the pick arm. `pick`
 * waits for the participant (no timer); every other phase advances on the
 * clock. `star` is terminal — there is no replay path, by product rule: a
 * burned wish is never shown again, so the animation can never run backward
 * or repeat.
 */

export type BurnPhase = "strike" | "pick" | "folded" | "burning" | "smoke" | "star";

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
  return "strike";
}

/** Advance one phase. `star` is terminal: advancing past it returns `star`.
 *  From `pick` this is the pick event's transition — callers drive it with
 *  the participant's tap, not a timer. */
export function advanceBurnPhase(phase: BurnPhase): BurnPhase {
  switch (phase) {
    case "strike":
      return "pick";
    case "pick":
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

/** The machine's one waiting phase: the opener has played, the jar is
 *  armed, and the clock holds until the participant picks. */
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
