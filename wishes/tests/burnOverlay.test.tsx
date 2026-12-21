// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import BurnOverlay, { momentGeometry } from "@/components/BurnOverlay";
import { BURN_MOMENT, CATCH_UP_SEQUENCE, REDUCED_MOTION } from "@/lib/burnMachine";

// jsdom does not implement matchMedia; the overlay reads reduced-motion.
// `__reducedMotion` flips the OS-level preference per test.
let __reducedMotion = false;
beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: __reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

function phase(): string | null {
  return screen.queryByRole("status")?.getAttribute("data-phase") ?? null;
}

describe("BurnOverlay", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("opens with the pick — the jar arms on arrival, before any fire", () => {
    const onPicking = vi.fn();
    render(<BurnOverlay onComplete={() => {}} picked={false} onPicking={onPicking} />);
    // Allie's order: the participant picks first — the machine opens in
    // `pick`, and the jar arms immediately.
    expect(phase()).toBe("pick");
    expect(onPicking).toHaveBeenCalledTimes(1);
  });

  it("holds the pick for as long as the participant thinks, then plays the moment", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onPicking = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={onPicking} />,
    );

    // The pick is event-driven: the clock holds — a long think changes
    // nothing until the participant taps.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(phase()).toBe("pick");
    expect(onPicking).toHaveBeenCalledTimes(1);

    // The pick lands: the moment plays for the wish they chose.
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={onPicking} />);
    expect(phase()).toBe("moment");
    // The player is in the screen: her cut, full-frame, muted.
    const moment = document.querySelector("video") as HTMLVideoElement | null;
    expect(moment).toBeTruthy();
    expect(moment!.muted).toBe(true);
    expect(moment!.getAttribute("playsinline")).not.toBeNull();
    expect(moment!.getAttribute("aria-hidden")).toBe("true");

    // The moment runs on the player's real duration (metadata-driven);
    // without metadata the sanity bound walks the ritual forward.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_200);
    });
    expect(phase()).toBe("settled");
  });

  it("completes exactly once, and never replays", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const onPicking = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={onComplete} picked={false} onPicking={onPicking} />,
    );

    rerender(<BurnOverlay onComplete={onComplete} picked={true} onPicking={onPicking} />);
    for (let tick = 0; tick < 9; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(phase()).toBe("settled");

    // Terminal: no further completion, no replay.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(phase()).toBe("settled");
  });

  it("the hand-off times itself from the clip's real duration — no hardcoded durations", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
    expect(phase()).toBe("moment");

    // A 4s replacement clip: metadata says 4s, the hand-off comes at 4s
    // plus the fade tail — not at any constant wired into the code.
    const moment = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(moment, "duration", { value: 4, configurable: true });
    await act(async () => {
      moment.dispatchEvent(new Event("loadedmetadata"));
    });
    // Not yet settled just after the clip would have ended.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_100);
    });
    expect(phase()).toBe("moment");
    // Through the fade tail: settled.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(phase()).toBe("settled");
  });

  it("skip completes exactly once, mid-moment", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    rerender(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);
  });

  it("skip during the pick jumps straight to completion", async () => {
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);
    expect(phase()).toBe("pick");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip during the moment also completes — every phase is skippable", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const onPicking = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={onComplete} picked={false} onPicking={onPicking} />,
    );

    rerender(<BurnOverlay onComplete={onComplete} picked={true} onPicking={onPicking} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000); // mid-moment
    });
    expect(phase()).toBe("moment");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("the condensed catch-up: one session, k moments, k landed wishes, one completion", async () => {
    // Allie, Dec 20 decision 5: k missed nights play ONE continuous
    // sequence — one pick up front, then compressed moments separated by
    // landing beats. Every wish still lands its own burn (one star per
    // missed night); onComplete fires once, at the end.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const onWishComplete = vi.fn();
    const onPicking = vi.fn();
    const { rerender } = render(
      <BurnOverlay
        onComplete={onComplete}
        onWishComplete={onWishComplete}
        sequenceCount={3}
        picked={false}
        onPicking={onPicking}
      />,
    );

    // One pick arms the whole session.
    rerender(
      <BurnOverlay
        onComplete={onComplete}
        onWishComplete={onWishComplete}
        sequenceCount={3}
        picked={true}
        onPicking={onPicking}
      />,
    );
    expect(phase()).toBe("moment");
    expect(onComplete).not.toHaveBeenCalled();

    // Wish 1: a 4s clip at the sequence rate plays in 2s wall time, then
    // the fade tail — and the machine BEATS instead of settling.
    let moment = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(moment, "duration", { value: 4, configurable: true });
    await act(async () => {
      moment.dispatchEvent(new Event("loadedmetadata"));
    });
    expect(moment.playbackRate).toBe(CATCH_UP_SEQUENCE.playbackRate);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_900);
    });
    expect(phase()).toBe("beat");
    expect(onWishComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();

    // The beat gives the star room to land, then the next moment mounts —
    // a fresh player, still rate-compressed, no second pick.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CATCH_UP_SEQUENCE.beatMs);
    });
    expect(phase()).toBe("moment");
    moment = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(moment, "duration", { value: 4, configurable: true });
    await act(async () => {
      moment.dispatchEvent(new Event("loadedmetadata"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_900);
    });
    expect(phase()).toBe("beat");
    expect(onWishComplete).toHaveBeenCalledTimes(2);

    // Wish 3 — the last — settles the sequence: one completion, ever.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CATCH_UP_SEQUENCE.beatMs);
    });
    moment = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(moment, "duration", { value: 4, configurable: true });
    await act(async () => {
      moment.dispatchEvent(new Event("loadedmetadata"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_900);
    });
    expect(phase()).toBe("settled");
    expect(onWishComplete).toHaveBeenCalledTimes(3);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skipping a sequence still lands every wish — skip fast-forwards, never cancels", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const onWishComplete = vi.fn();
    const { rerender } = render(
      <BurnOverlay
        onComplete={onComplete}
        onWishComplete={onWishComplete}
        sequenceCount={5}
        picked={false}
        onPicking={() => {}}
      />,
    );
    rerender(
      <BurnOverlay
        onComplete={onComplete}
        onWishComplete={onWishComplete}
        sequenceCount={5}
        picked={true}
        onPicking={() => {}}
      />,
    );
    // Skip mid-moment of wish 1 of 5: all five burns land, once.
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onWishComplete).toHaveBeenCalledTimes(5);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(phase()).toBe("settled");
  });

  it("reduced motion's condensed sequence: still glow beats, ONE Continue for the whole sequence", async () => {
    // The documented choice: each wish gets a compressed static-glow beat
    // (no motion, no per-wish taps — a long catch-up must not become a
    // wait), and a single Continue arms after the FINAL wish's dwell.
    // Skip remains available throughout.
    __reducedMotion = true;
    try {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onComplete = vi.fn();
      const onWishComplete = vi.fn();
      const { rerender } = render(
        <BurnOverlay
          onComplete={onComplete}
          onWishComplete={onWishComplete}
          sequenceCount={2}
          picked={false}
          onPicking={() => {}}
        />,
      );
      rerender(
        <BurnOverlay
          onComplete={onComplete}
          onWishComplete={onWishComplete}
          sequenceCount={2}
          picked={true}
          onPicking={() => {}}
        />,
      );
      expect(phase()).toBe("moment");

      // Wish 1's compressed dwell advances on its own — no Continue yet,
      // no tap wanted mid-sequence.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REDUCED_MOTION.sequenceGlowHoldMs + 100);
      });
      expect(phase()).toBe("beat");
      expect(onWishComplete).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();

      // Wish 2 — the final glow — holds the full spec dwell, then ONE
      // Continue arms for the whole sequence.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(CATCH_UP_SEQUENCE.beatMs);
      });
      expect(phase()).toBe("moment");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REDUCED_MOTION.glowHoldMs + 100);
      });
      expect(onComplete).not.toHaveBeenCalled();
      const continueBtn = screen.getByRole("button", { name: "Continue" });

      // No clock releases the final glow; the tap lands the last burn.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(onComplete).not.toHaveBeenCalled();
      await userEvent.click(continueBtn);
      expect(onWishComplete).toHaveBeenCalledTimes(2);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(phase()).toBe("settled");
    } finally {
      __reducedMotion = false;
    }
  });

  it("mounts exactly one decorative player — Allie's cut, web-delivered", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );
    // Before the pick: no video at all.
    expect(document.querySelector("video")).toBeNull();

    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
    const videos = document.querySelectorAll("video");
    expect(videos).toHaveLength(1);
    const moment = videos[0];
    // Sourced from the parameterized moment config (the swap seam), with
    // a poster so mounting never flashes.
    expect(moment.getAttribute("src")).toMatch(/^\/burn\/.+\.mp4$/);
    expect(moment.getAttribute("poster")).toMatch(/^\/burn\/.+\.(jpg|png)$/);
    expect(moment.getAttribute("autoplay")).not.toBeNull();
  });

  it("the moment's player contains, never covers — the whole jar stays in frame", () => {
    // Regression pin (Dec 21 walkthrough): a stale deploy resurrected
    // `object-fit: cover` on .moment, and the 720x1280 clip scaled to a
    // desktop viewport's width — a full-bleed zoomed jar body, lid out of
    // frame. `contain` letterboxes instead (invisible on the clip's own
    // night black) so the video jar reads as the scene's jar at every
    // viewport shape, phone takeover included. Read from the file itself:
    // jsdom computes no layout, so the CSS source is the honest surface.
    const css = readFileSync(
      resolve(__dirname, "../src/components/BurnOverlay.module.css"),
      "utf8",
    );
    const momentRule = css.slice(css.indexOf(".moment {"), css.indexOf("@keyframes moment-in"));
    expect(momentRule).toContain("object-fit: contain");
    expect(momentRule).not.toContain("object-fit: cover");
  });

  it("reduced motion never shows the player — the glow frame carries the beat", async () => {
    // The videos mount (they are decorative and muted); the reduced-motion
    // media query hides the player entirely (display: none) — the glow
    // frame and the crossfade grammar carry every beat.
    const css = readFileSync(
      resolve(__dirname, "../src/components/BurnOverlay.module.css"),
      "utf8",
    );
    const reduced = css.slice(
      css.indexOf("(prefers-reduced-motion: reduce)"),
      css.indexOf("/* — The glow frame"),
    );
    expect(reduced).toContain(".moment");
    expect(reduced).toContain("display: none");
    // The glow frame renders only under the reduced-motion preference —
    // the component gates it (no flash for motion-tolerant participants).
    expect(css).toContain(".glowFrame");
  });

  it("reduced motion: the glow holds its dwell, then Continue releases — no clock does", async () => {
    // Punch-list item 6: reduced motion gets the ritual, not a skip. The
    // static glow holds 3–4 seconds, a tap-to-continue control appears,
    // and the release to post-burn is the participant's tap.
    __reducedMotion = true;
    try {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onComplete = vi.fn();
      const { rerender } = render(
        <BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />,
      );
      rerender(<BurnOverlay onComplete={onComplete} picked={true} onPicking={() => {}} />);
      expect(phase()).toBe("moment");

      // Mid-dwell: no Continue yet, and the old 800ms skip-past is gone —
      // the glow is still holding well past it.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REDUCED_MOTION.glowHoldMs - 500);
      });
      expect(phase()).toBe("moment");
      expect(onComplete).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();

      // The dwell completes: Continue appears.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });
      expect(phase()).toBe("moment");
      expect(onComplete).not.toHaveBeenCalled();
      const continueBtn = screen.getByRole("button", { name: "Continue" });

      // No clock releases the glow: long after any legacy bound, only the
      // participant's tap does.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(phase()).toBe("moment");
      expect(onComplete).not.toHaveBeenCalled();

      // The tap releases to post-burn, exactly once.
      await userEvent.click(continueBtn);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(phase()).toBe("settled");
    } finally {
      __reducedMotion = false;
    }
  });
});

describe("the moment owns the screen", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    delete document.body.dataset.burnMoment;
  });

  it("stands the scene down while the film plays, and returns it for the crossfade tail", async () => {
    // Regression pin (Dec 21, fl_2c55LlG1): the burn stage's stacking
    // context sat at z 5 while the scene's own layers painted above it —
    // the pile's upper slips (z up to 13) and the view picker (z 7)
    // rendered right on top of the playing film. The scene now stands
    // down (body[data-burn-moment], CSS in globals.css) while the moment
    // plays and comes back the instant the crossfade tail starts.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );
    // Pick phase: the scene is the screen — no standdown.
    expect(document.body.dataset.burnMoment).toBeUndefined();

    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
    expect(phase()).toBe("moment");
    expect(document.body.dataset.burnMoment).toBe("true");

    // The tail (`fading`) hands the screen back: the film dissolves over
    // the live scene — the star lands, the pile decrements — exactly as
    // the established flow promises.
    const moment = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(moment, "duration", { value: 4, configurable: true });
    await act(async () => {
      moment.dispatchEvent(new Event("loadedmetadata"));
      await vi.advanceTimersByTimeAsync(4_000);
    });
    expect(document.body.dataset.burnMoment).toBeUndefined();
    expect(phase()).toBe("moment"); // mid-tail: still the moment phase

    // Once settled the scene is back for good — no attribute lingers.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(BURN_MOMENT.fadeTailMs);
    });
    expect(phase()).toBe("settled");
    expect(document.body.dataset.burnMoment).toBeUndefined();
  });

  it("reduced motion never stands the scene down — the glow needs it", async () => {
    __reducedMotion = true;
    try {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { rerender } = render(
        <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
      );
      rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
      expect(phase()).toBe("moment");
      expect(document.body.dataset.burnMoment).toBeUndefined();
    } finally {
      __reducedMotion = false;
    }
  });

  it("the desktop player is jar-matched: same width, same base, no crossfade pop", () => {
    // The clip's jar (measured off the poster: 330px wide, base on the
    // sill at y 948 in the 720×1280 frame) must land exactly on the live
    // jar's width and base — the crossfade hands one jar to the other.
    const geo = momentGeometry(720, 1280, {
      left: 628,
      width: 184,
      bottom: 440,
      height: 300,
    });
    expect(geo).not.toBeNull();
    const scale = 184 / 330;
    expect(geo!.width).toBeCloseTo(720 * scale, 6);
    expect(geo!.height).toBeCloseTo(1280 * scale, 6);
    // The clip jar's center-x (205 + 330/2) lands on the live jar's
    // center-x (628 + 184/2); the clip jar's base (948) on its base (440).
    expect(geo!.left).toBeCloseTo(628 + 184 / 2 - (205 + 330 / 2) * scale, 6);
    expect(geo!.top).toBeCloseTo(440 - 948 * scale, 6);
    // Missing anything (no metadata, zero-size jar): the full-frame
    // takeover stays — the fallback is never worse than today.
    expect(momentGeometry(0, 1280, { left: 0, width: 184, bottom: 0, height: 300 })).toBeNull();
    expect(momentGeometry(720, 1280, { left: 0, width: 0, bottom: 0, height: 300 })).toBeNull();
  });

  it("the burn stage outranks every layer the scene paints (CSS source pin)", () => {
    // jsdom computes no layout, so the CSS source is the honest surface.
    // The invariant: the burn stage's stacking context (.burnAnchor) sits
    // above the scene's own painted layers — the slip pile's slots run
    // z 1..13 (slipPileSlot) and the view picker rides z 7 — or the scene
    // paints back over the film. The staging preview bar (z 40) stands
    // down via body[data-burn-moment] instead.
    const sceneCss = readFileSync(
      resolve(__dirname, "../src/components/WindowsillScene.module.css"),
      "utf8",
    );
    const anchorRule = sceneCss.slice(
      sceneCss.indexOf(".burnAnchor {"),
      sceneCss.indexOf("/* Fold-and-settle"),
    );
    const anchorZ = Number(anchorRule.match(/z-index:\s*(\d+)/)?.[1]);
    expect(anchorZ).toBeGreaterThan(13); // the pile's crown slip
    const viewRowRule = sceneCss.slice(sceneCss.indexOf(".viewRow {"), sceneCss.indexOf(".sill {"));
    const viewRowZ = Number(viewRowRule.match(/z-index:\s*(\d+)/)?.[1]);
    expect(viewRowZ).toBeLessThan(anchorZ);

    // The standdown itself: scene hidden (delayed past the player's
    // fade-in), the burn stage exempt, the preview bar down with it.
    const globals = readFileSync(
      resolve(__dirname, "../src/app/globals.css"),
      "utf8",
    );
    const standdown = globals.slice(
      globals.indexOf("body[data-burn-moment] [data-burn-scene]"),
      globals.indexOf(".remaining {"),
    );
    expect(standdown).toContain("visibility: hidden");
    expect(standdown).toContain("600ms"); // the moment-in fade, not a flash
    expect(standdown).toContain("[data-burn-stage]");
    expect(standdown).toContain("visibility: visible");
    expect(standdown).toContain("[data-burn-preview-bar]");
  });
});
