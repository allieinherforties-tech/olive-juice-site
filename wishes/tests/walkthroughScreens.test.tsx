// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import WalkthroughScreen from "@/components/walkthrough/WalkthroughScreen";
import { findWalkthroughStage } from "@/lib/walkthrough";
import { MAGIC_LINK, NIGHTLY } from "@/lib/copy";
import { MAGIC_SENT_GO_BACK, MAGIC_SENT_REASSURANCE } from "@/components/RitualApp";

// jsdom does not implement matchMedia; the burn overlay reads reduced-motion.
beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

const nightlyBurn = findWalkthroughStage("nightly-burn");
const postBurnFinalNight = findWalkthroughStage("post-burn-final-night");
const magicSent = findWalkthroughStage("magic-link-sent");

describe("walkthrough burn stage (review finding 4)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("holds on the post-burn moment after the star lands", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    if (!nightlyBurn || !nightlyBurn.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={nightlyBurn} />);

    fireEvent.click(screen.getByRole("button", { name: "Set it alight" }));

    // Burning (4.5s) + smoke (3.5s) land the star (the folded tick hands
    // off first). onComplete fires at star entry — the live hold's beat.
    // Advance in chunks: one giant step can skip the timeouts scheduled
    // mid-advance by the phase-effect re-renders.
    for (let tick = 0; tick < 8; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }

    // The hold: the post-burn line and a Continue control — not a snap
    // back to the pre-burn invitation.
    expect(screen.getByText(NIGHTLY.postBurnLine)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(screen.queryByText(NIGHTLY.preBurnInvitation)).toBeNull();
    expect(screen.queryByRole("button", { name: "Set it alight" })).toBeNull();

    // Continue ends the hold; the stage is replayable again.
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Set it alight" })).toBeTruthy();
  });
});

describe("walkthrough post-burn final-night stage (OD-6)", () => {
  afterEach(cleanup);

  it("shows the keeper alone and the count-of-one remaining line", () => {
    if (!postBurnFinalNight || !postBurnFinalNight.available)
      throw new Error("stage missing");
    render(<WalkthroughScreen stage={postBurnFinalNight} />);

    // The final night's post-burn state: twelve fires lit, the keeper
    // alone folded in the bowl, so the remaining line reads Moreno's
    // final-night sentence — the copy the regular post-burn stage
    // (one fire, eleven folded) can never show.
    expect(screen.getByText(NIGHTLY.postBurnLine)).toBeTruthy();
    expect(screen.getByText(NIGHTLY.remainingFinalNight)).toBeTruthy();
    expect(screen.queryByText(NIGHTLY.remainingTemplate)).toBeNull();
    // All twelve fires lit: the progress dots read the full count.
    expect(screen.getByRole("img", { name: "12 of 12 fires lit" })).toBeTruthy();
  });
});

describe("walkthrough magic-link sent screen (review finding 7)", () => {
  afterEach(cleanup);

  it("has the reassurance line and a way back, not a bare heading", () => {
    if (!magicSent || !magicSent.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={magicSent} />);
    expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy();
    expect(screen.getByText(MAGIC_SENT_REASSURANCE)).toBeTruthy();
    expect(screen.getByRole("button", { name: MAGIC_SENT_GO_BACK })).toBeTruthy();
  });
});
