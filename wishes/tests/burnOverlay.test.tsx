// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import BurnOverlay from "@/components/BurnOverlay";

// jsdom does not implement matchMedia; the overlay reads reduced-motion.
beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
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
    // Allie's corrected order: the participant picks first — the machine
    // opens in `pick`, and the jar arms immediately.
    expect(phase()).toBe("pick");
    expect(onPicking).toHaveBeenCalledTimes(1);
  });

  it("waits in the pick for as long as the participant thinks, then strikes", async () => {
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

    // The pick lands: the strike plays for the wish they chose.
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={onPicking} />);
    expect(phase()).toBe("strike");

    // The strike plays on the clock (3.2s), then the slip rises.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3300);
    });
    expect(phase()).toBe("folded");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(phase()).toBe("burning");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4600);
    });
    expect(phase()).toBe("smoke");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3600);
    });
    expect(phase()).toBe("star");
  });

  it("completes exactly once at the star, and never replays", async () => {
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
    expect(phase()).toBe("star");

    // Terminal: no further completion, no replay.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip completes exactly once, mid-animation", async () => {
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip during the pick jumps straight to completion", async () => {
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);
    expect(phase()).toBe("pick");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip during the strike also completes — every phase is skippable", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />,
    );

    rerender(<BurnOverlay onComplete={onComplete} picked={true} onPicking={() => {}} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000); // mid-strike
    });
    expect(phase()).toBe("strike");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("mounts the real-footage bodies at each fire beat — flare, wick flame, poof, plume", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );

    // Before the strike: no footage at all — the match waits unlit.
    expect(document.querySelector("video")).toBeNull();

    // At the drag's end (STRIKE_AT), the flame burst mounts.
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1400);
    });
    const flare = document.querySelector('video[src="/burn/flare.webm"]');
    expect(flare).toBeTruthy();
    // Muted and decorative: the fire never speaks. (React renders muted
    // as a property, not an attribute.)
    expect(flare!.getAttribute("aria-hidden")).toBe("true");
    expect((flare as HTMLVideoElement).muted).toBe(true);

    // The ignition poof mounts at the catch and PERSISTS into the smoke
    // phase — the billow thins into the rising plume, one breath.
    // Chunked advances: one giant step can skip the timeouts scheduled
    // mid-advance by the phase-effect re-renders (the walkthrough tests
    // document the same quirk).
    for (let tick = 0; tick < 8; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_050); // ≈ 8400ms: catch has fired
      });
    }
    expect(document.querySelector('video[src="/burn/poof.webm"]')).toBeTruthy();
    // The wick flame: the real seated flame rides the candle from the
    // catch onward.
    expect(document.querySelector('video[src="/burn/wick.webm"]')).toBeTruthy();
    // Two dozen embers — the reel's crowd of point sources — are mounted
    // as spans in the ember field.
    const emberCount = document.querySelectorAll(`span[class*="ember"]`).length;
    expect(emberCount).toBeGreaterThanOrEqual(24);
    for (let tick = 0; tick < 2; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_050); // burning → smoke
      });
    }
    expect(document.querySelector('video[src="/burn/poof.webm"]')).toBeTruthy();
    expect(document.querySelector('video[src="/burn/plume.webm"]')).toBeTruthy();
  });

  it("rides the same wick-flame footage on the candle from the catch onward", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={() => {}} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1400);
    });
    for (let tick = 0; tick < 8; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_050);
      });
    }
    // The candle's unlit wick has been replaced by the seated flame: the
    // wick-flame footage lives inside the candle block.
    const candleFlame = document.querySelector(
      'span[class*="footageWick"] video[src="/burn/wick.webm"]',
    );
    expect(candleFlame).toBeTruthy();
    // And the blue combustion dome sits at its base.
    expect(document.querySelector(`span[class*="flameBase"]`)).toBeTruthy();
  });

  it("reduced motion hides the footage in CSS — the crossfade carries the beat", async () => {
    // The videos mount (they are decorative and muted); the reduced-motion
    // media query hides every .footage element (and the wick flame's
    // wrapper) — the brief glow frame and the crossfade carry every beat.
    const css = readFileSync(
      resolve(__dirname, "../src/components/BurnOverlay.module.css"),
      "utf8",
    );
    const reduced = css.slice(
      css.indexOf("(prefers-reduced-motion: reduce)"),
      css.indexOf("@keyframes slip-fade"),
    );
    expect(reduced).toContain(".footage");
    expect(reduced).toContain(".footageWick");
    expect(reduced).toContain("display: none");
  });
});
