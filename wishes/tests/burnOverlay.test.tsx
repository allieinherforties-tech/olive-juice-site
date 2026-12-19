// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

  it("opens with the strike on its own — no hands, no tap needed first", () => {
    const onPicking = vi.fn();
    render(<BurnOverlay onComplete={() => {}} picked={false} onPicking={onPicking} />);
    // The opener is the opening act: the overlay mounts straight into the
    // strike, before any pick.
    expect(phase()).toBe("strike");
    expect(onPicking).not.toHaveBeenCalled();
  });

  it("walks strike → pick, arms the jar, then waits for the participant", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onPicking = vi.fn();
    const { rerender } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={onPicking} />,
    );

    // The strike plays on the clock (3.2s)…
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3300);
    });
    expect(phase()).toBe("pick");
    // …and only then does the jar arm.
    expect(onPicking).toHaveBeenCalledTimes(1);

    // The pick is event-driven: the clock holds — a long think changes
    // nothing until the participant taps.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(phase()).toBe("pick");

    // The pick lands: the slip rises to the lit match.
    rerender(<BurnOverlay onComplete={() => {}} picked={true} onPicking={onPicking} />);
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

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3300); // strike → pick
    });
    rerender(<BurnOverlay onComplete={onComplete} picked={true} onPicking={onPicking} />);
    for (let tick = 0; tick < 7; tick += 1) {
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

  it("skip during the strike jumps straight to completion", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000); // mid-strike
    });
    expect(phase()).toBe("strike");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip during the pick also completes — every phase is skippable", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} picked={false} onPicking={() => {}} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3300); // strike → pick
    });
    expect(phase()).toBe("pick");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
