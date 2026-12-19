import { describe, expect, it } from "vitest";
import {
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
  PHASE_MS,
  totalBurnMs,
} from "@/lib/burnMachine";

describe("burn state machine", () => {
  it("starts folded", () => {
    expect(initialBurnPhase()).toBe("folded");
  });

  it("walks folded → match → burning → smoke → star", () => {
    expect(advanceBurnPhase("folded")).toBe("match");
    expect(advanceBurnPhase("match")).toBe("burning");
    expect(advanceBurnPhase("burning")).toBe("smoke");
    expect(advanceBurnPhase("smoke")).toBe("star");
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
    expect(isBurnTerminal("folded")).toBe(false);
    expect(isBurnTerminal("match")).toBe(false);
    expect(isBurnTerminal("burning")).toBe(false);
    expect(isBurnTerminal("smoke")).toBe(false);
  });

  it("the whole burn stays under a minute", () => {
    expect(totalBurnMs()).toBe(
      PHASE_MS.match + PHASE_MS.burning + PHASE_MS.smoke + PHASE_MS.star,
    );
    expect(totalBurnMs()).toBeLessThan(60_000);
  });
});
