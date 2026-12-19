import { describe, expect, it } from "vitest";
import {
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
  isPickPhase,
  PHASE_MS,
  totalBurnMs,
} from "@/lib/burnMachine";

describe("burn state machine", () => {
  it("starts with the pick — the participant chooses before any fire", () => {
    expect(initialBurnPhase()).toBe("pick");
  });

  it("walks pick → strike → folded → burning → smoke → star", () => {
    expect(advanceBurnPhase("pick")).toBe("strike");
    expect(advanceBurnPhase("strike")).toBe("folded");
    expect(advanceBurnPhase("folded")).toBe("burning");
    expect(advanceBurnPhase("burning")).toBe("smoke");
    expect(advanceBurnPhase("smoke")).toBe("star");
  });

  it("pick is the machine's one event-driven phase — no clock duration", () => {
    expect(isPickPhase("pick")).toBe(true);
    // The pick waits for the participant: it has no entry in PHASE_MS.
    expect("pick" in PHASE_MS).toBe(false);
    // Every other phase advances on the clock.
    for (const phase of ["strike", "folded", "burning", "smoke", "star"] as const) {
      expect(isPickPhase(phase)).toBe(false);
    }
  });

  it("star is terminal — no replay path", () => {
    expect(advanceBurnPhase("star")).toBe("star");
    expect(isBurnTerminal("star")).toBe(true);
    // Walking forward again never leaves the terminal state.
    let phase = advanceBurnPhase("star") as ReturnType<typeof advanceBurnPhase>;
    for (let i = 0; i < 5; i++) phase = advanceBurnPhase(phase);
    expect(phase).toBe("star");
  });

  it("no earlier phase is terminal", () => {
    for (const phase of ["pick", "strike", "folded", "burning", "smoke"] as const) {
      expect(isBurnTerminal(phase)).toBe(false);
    }
  });

  it("the whole burn stays under a minute", () => {
    expect(totalBurnMs()).toBe(
      PHASE_MS.strike +
        PHASE_MS.folded +
        PHASE_MS.burning +
        PHASE_MS.smoke +
        PHASE_MS.star,
    );
    expect(totalBurnMs()).toBeLessThan(60_000);
  });
});
