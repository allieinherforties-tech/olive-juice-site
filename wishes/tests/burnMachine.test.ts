import { describe, expect, it } from "vitest";
import {
  BURN_MOMENT,
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
  isPickPhase,
  PHASE_MS,
  REDUCED_MOTION,
  totalBurnMs,
} from "@/lib/burnMachine";

describe("burn state machine", () => {
  it("starts with the pick — the participant chooses before any fire", () => {
    expect(initialBurnPhase()).toBe("pick");
  });

  it("walks pick → moment → settled — the filmed cut carries the old arc", () => {
    // Allie's Dec 20 direction: the strike, burn, smoke and star are all
    // IN the video now — one `moment` replaces the five-phase CSS arc.
    expect(advanceBurnPhase("pick")).toBe("moment");
    expect(advanceBurnPhase("moment")).toBe("settled");
  });

  it("pick is the machine's one event-driven phase — no clock duration", () => {
    expect(isPickPhase("pick")).toBe(true);
    // The pick waits for the participant: it has no entry in PHASE_MS.
    expect("pick" in PHASE_MS).toBe(false);
    // The moment advances on the clock (the player's real duration drives
    // the hand-off; PHASE_MS.moment is only the sanity bound).
    expect(isPickPhase("moment")).toBe(false);
  });

  it("settled is terminal — no replay path", () => {
    expect(advanceBurnPhase("settled")).toBe("settled");
    expect(isBurnTerminal("settled")).toBe(true);
    // Walking forward again never leaves the terminal state.
    let phase = advanceBurnPhase("settled") as ReturnType<typeof advanceBurnPhase>;
    for (let i = 0; i < 5; i++) phase = advanceBurnPhase(phase);
    expect(phase).toBe("settled");
  });

  it("no earlier phase is terminal", () => {
    for (const phase of ["pick", "moment"] as const) {
      expect(isBurnTerminal(phase)).toBe(false);
    }
  });

  it("the whole burn stays under a minute", () => {
    expect(totalBurnMs()).toBe(PHASE_MS.moment + BURN_MOMENT.fadeTailMs);
    expect(totalBurnMs()).toBeLessThan(60_000);
  });

  it("the reduced-motion glow holds 3–4 seconds before Continue arms", () => {
    // Punch-list item 6: the spec promises a static glow treatment, not a
    // skip. The dwell sits inside the spec's 3–4 second window.
    expect(REDUCED_MOTION.glowHoldMs).toBeGreaterThanOrEqual(3_000);
    expect(REDUCED_MOTION.glowHoldMs).toBeLessThanOrEqual(4_000);
  });

  it("the moment is parameterized — a replacement clip is a file drop", () => {
    // The player reads src, poster and geometry from BURN_MOMENT — no
    // hardcoded durations or frame assumptions anywhere else.
    expect(BURN_MOMENT.src).toMatch(/^\/burn\/.+\.mp4$/);
    expect(BURN_MOMENT.poster).toMatch(/^\/burn\/.+\.(jpg|png)$/);
    expect(BURN_MOMENT.cropWidth).toBeGreaterThan(0);
    expect(BURN_MOMENT.cropTop).toBeGreaterThanOrEqual(0);
    // The sanity bound outlives the clip's real duration plus stall
    // headroom — the machine can never hang on a slow fetch.
    expect(PHASE_MS.moment).toBeGreaterThan(0);
  });
});
