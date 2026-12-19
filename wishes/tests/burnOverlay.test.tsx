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

  it("walks folded → match → burning → smoke → star and completes once", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} />);

    expect(phase()).toBe("folded");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(phase()).toBe("match");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4600);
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
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));

    // Terminal: no further completion, no replay.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip completes exactly once, mid-animation", async () => {
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} />);
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("skip during the strike jumps straight to completion", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onComplete = vi.fn();
    render(<BurnOverlay onComplete={onComplete} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000); // mid-strike
    });
    expect(phase()).toBe("match");
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
