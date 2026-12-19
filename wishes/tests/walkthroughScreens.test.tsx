// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import WalkthroughScreen from "@/components/walkthrough/WalkthroughScreen";
import { findWalkthroughStage } from "@/lib/walkthrough";
import { MAGIC_LINK, NIGHTLY, SIGNUP, WELCOME } from "@/lib/copy";
import { TAP_BURN_LABEL } from "@/components/WindowsillScene";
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
const welcomeFirstImpression = findWalkthroughStage("welcome-first-impression");
const welcome = findWalkthroughStage("welcome");
const storyOverlay = findWalkthroughStage("story-overlay");

function requireStage(stage: ReturnType<typeof findWalkthroughStage>) {
  if (!stage || !stage.available) throw new Error("stage missing");
  return stage;
}

describe("walkthrough Door stages (OD-4, PR A)", () => {
  afterEach(cleanup);

  it("first impression holds the pre-fade sky: no words, no controls", () => {
    render(<WalkthroughScreen stage={requireStage(welcomeFirstImpression)} />);
    // The pinned empty sky is reviewable on purpose — the fade must never
    // read as loading, so the walkthrough shows the before state too.
    expect(screen.queryByText(WELCOME.doorLine)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("the invitation shows the Door copy, and Begin reveals the signup form", async () => {
    const user = userEvent.setup();
    render(<WalkthroughScreen stage={requireStage(welcome)} />);
    expect(screen.getByText(WELCOME.doorLine)).toBeTruthy();
    expect(screen.getByRole("button", { name: WELCOME.beginButton })).toBeTruthy();
    expect(screen.getByRole("button", { name: WELCOME.storyLink })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: WELCOME.beginButton }));
    expect(screen.getByRole("button", { name: SIGNUP.submit })).toBeTruthy();
    // The invitation copy stays; only the CTA swaps for the form.
    expect(screen.getByText(WELCOME.doorLine)).toBeTruthy();
  });

  it("the story overlay opens the letter verbatim and closes back to the invitation", async () => {
    const user = userEvent.setup();
    render(<WalkthroughScreen stage={requireStage(storyOverlay)} />);
    const dialog = screen.getByRole("dialog", { name: WELCOME.storyLink });
    expect(dialog).toBeTruthy();
    // Allie's narrative, whole — the overlay retypes nothing. Compared
    // raw: the explanation carries real paragraph breaks, which RTL's
    // string matcher does not normalize across in this setup.
    const narrative = dialog.querySelector("p");
    expect(narrative?.textContent).toBe(WELCOME.explanation);

    await user.click(screen.getByRole("button", { name: "Close the story" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(WELCOME.doorLine)).toBeTruthy();
  });
});

describe("walkthrough burn stage (review finding 4)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("holds on the post-burn moment after the star lands", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    if (!nightlyBurn || !nightlyBurn.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={nightlyBurn} />);

    fireEvent.click(screen.getByRole("button", { name: TAP_BURN_LABEL }));

    // Match (1.5s) + burning (4.5s) + smoke (3.5s) land the star (the
    // folded tick hands off first). onComplete fires at star entry — the
    // live hold's beat. Advance in chunks: one giant step can skip the
    // timeouts scheduled mid-advance by the phase-effect re-renders.
    for (let tick = 0; tick < 9; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }

    // The hold: the post-burn line and a Continue control — not a snap
    // back to the pre-burn invitation.
    expect(screen.getByText(NIGHTLY.postBurnLine)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(screen.queryByText(NIGHTLY.preBurnInvitation)).toBeNull();
    expect(screen.queryByRole("button", { name: TAP_BURN_LABEL })).toBeNull();

    // Continue ends the hold; the stage is replayable again.
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy();
    expect(screen.getByRole("button", { name: TAP_BURN_LABEL })).toBeTruthy();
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
