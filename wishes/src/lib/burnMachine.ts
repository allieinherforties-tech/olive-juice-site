/**
 * The burn state machine: folded → burning → smoke → star.
 * `star` is terminal — there is no replay path, by product rule: a burned
 * wish is never shown again, so the animation can never run backward or repeat.
 */

export type BurnPhase = "folded" | "burning" | "smoke" | "star";

/** Phase durations in ms; the whole burn lands under a minute (~10s). */
export const PHASE_MS: Record<Exclude<BurnPhase, "folded">, number> = {
  burning: 4500,
  smoke: 3500,
  star: 2000,
};

export function initialBurnPhase(): BurnPhase {
  return "folded";
}

/** Advance one phase. `star` is terminal: advancing past it returns `star`. */
export function advanceBurnPhase(phase: BurnPhase): BurnPhase {
  switch (phase) {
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

export function isBurnTerminal(phase: BurnPhase): boolean {
  return phase === "star";
}

/** Total ms from flame to settled star. */
export function totalBurnMs(): number {
  return PHASE_MS.burning + PHASE_MS.smoke + PHASE_MS.star;
}
