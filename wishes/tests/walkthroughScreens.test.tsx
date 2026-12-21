// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import WalkthroughScreen from "@/components/walkthrough/WalkthroughScreen";
import { findWalkthroughStage, SAMPLE_WISHES } from "@/lib/walkthrough";
import { MAGIC_LINK, NIGHTLY, nextNightEmailLine, WRITING, WELCOME, SIGNUP, welcomeFirstFireLine } from "@/lib/copy";
import { litNight } from "@/lib/nights";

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

  it("the invitation is the combined page: Door copy plus the inline signup form", () => {
    render(<WalkthroughScreen stage={requireStage(welcome)} />);
    expect(screen.getByText(WELCOME.doorLine)).toBeTruthy();
    expect(screen.getByRole("button", { name: WELCOME.storyLink })).toBeTruthy();
    // One screen of copy (Allie, Dec 20): the explainer sub is gone from
    // the Door — the story overlay carries that information. The deck's
    // original line remains the export's "date" case (her final call after
    // two rewordings); the rendered line is computed from the clock below.
    expect(screen.queryByText(WELCOME.headline)).toBeNull();
    // The Door's first-wish line is computed from the visitor's own clock
    // (the evergreen-date fix): the walkthrough pins the same expression
    // RitualApp renders — the deck's December sentence before the ritual,
    // the near phrase on the boundary days, and the deck's late-joiner
    // swap once night 1 has lit. Never a stale date.
    const now = new Date();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const doorLine =
      litNight(now, timeZone) >= 1
        ? WELCOME.firstFireLineLateJoiner
        : welcomeFirstFireLine(now, timeZone);
    expect(screen.getByText(doorLine)).toBeTruthy();

    // Combined page (Allie, Dec 20, supersedes PR #78's Begin-reveals-
    // form pass): no Begin step — the form renders inline, and the
    // submit re-adopts the Door's button copy (her follow-up replacing
    // 'Light the candle').
    expect(screen.getByRole("button", { name: SIGNUP.submit })).toBeTruthy();
    // Both helpers stand under their captions (Allie's second Dec 20
    // correction restored the first-name helper; the email helper was
    // never removed in the end).
    expect(screen.getByText(SIGNUP.firstNameHelper)).toBeTruthy();
    expect(screen.getByText(SIGNUP.emailHelper)).toBeTruthy();
    // Privacy line wrapped in parentheses (Allie, Dec 20, PR #85).
    expect(screen.getByText(SIGNUP.privacyLine)).toBeTruthy();
    expect(SIGNUP.privacyLine).toBe("(Your wishes stay encrypted, unread by anyone.)");
    // The Door copy stays on the same screen — nothing swaps out.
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

describe("walkthrough Writing Desk stepper stages (OD-4, PR B)", () => {
  afterEach(cleanup);

  it("writing-empty holds the stepper's first blank slip", () => {
    render(
      <WalkthroughScreen stage={requireStage(findWalkthroughStage("writing-empty"))} />,
    );
    // One slip on screen, the visible counter matching its label, the
    // nudge above (Dec 20 sweep: three short lines, one string),
    // and the fold still locked.
    expect(
      screen.getByText((_, el) => el?.textContent === WRITING.guidance),
    ).toBeTruthy();
    expect(screen.getByText("Wish 1 of 13")).toBeTruthy();
    expect(screen.getByLabelText("Wish 1 of 13")).toBeTruthy();
    const fold = screen.getByRole("button", { name: WRITING.save });
    expect((fold as HTMLButtonElement).disabled).toBe(true);
    // The Back control is dead on the first slip.
    expect(
      (screen.getByRole("button", { name: "Back" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("writing-prefilled shows the first slip written with the fold armed", () => {
    render(
      <WalkthroughScreen stage={requireStage(findWalkthroughStage("writing-prefilled"))} />,
    );
    expect(
      (screen.getByLabelText("Wish 1 of 13") as HTMLTextAreaElement).value,
    ).toBe(SAMPLE_WISHES[0]);
    const fold = screen.getByRole("button", { name: WRITING.save });
    expect((fold as HTMLButtonElement).disabled).toBe(false);
  });

  it("writing-mid-stepper pins slip 7 and Next advances one slip", async () => {
    const user = userEvent.setup();
    render(
      <WalkthroughScreen stage={requireStage(findWalkthroughStage("writing-mid-stepper"))} />,
    );
    expect(screen.getByText("Wish 7 of 13")).toBeTruthy();
    // Slips 1-6 are written; slip 7 is the one on screen, still blank.
    expect(
      (screen.getByLabelText("Wish 7 of 13") as HTMLTextAreaElement).value,
    ).toBe("");

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Wish 8 of 13")).toBeTruthy();
    expect(screen.getByLabelText("Wish 8 of 13")).toBeTruthy();
  });

  it("writing-list shows all thirteen labelled slips, no nudge (Dec 20 copy pass)", () => {
    render(
      <WalkthroughScreen stage={requireStage(findWalkthroughStage("writing-list"))} />,
    );
    // Her tab-4 pass: the nudge is redundant on the list — it leads the
    // stepper only.
    expect(screen.queryByText(WRITING.guidance)).toBeNull();
    for (let i = 1; i <= 13; i += 1) {
      expect(screen.getByLabelText(`Wish ${i} of 13`)).toBeTruthy();
    }
    // A way back to one slip at a time.
    expect(screen.getByRole("button", { name: "One at a time" })).toBeTruthy();
  });
});

describe("walkthrough burn stage (review finding 4)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("arms the pick on arrival, strikes after the pick, then burns to the held star", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    if (!nightlyBurn || !nightlyBurn.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={nightlyBurn} />);

    // Allie's corrected order: the jar is armed from arrival — the pick
    // is the first act, before any fire.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    // Option B: every slip is tappable and shares the one label stem (the
    // choice is blind; each name adds its pile position), so the pick is
    // any of them — take the first.
    const [pick] = screen.getAllByRole("button", {
      name: /^Burn tonight's wish/,
    });
    expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy();

    // The pick lands: the strike plays for the chosen wish (3.2s), then
    // folded (1.5s) + burning (4.5s) + smoke (3.5s) land the star.
    // Advance in chunks: one giant step can skip the timeouts scheduled
    // mid-advance by the phase-effect re-renders.
    fireEvent.click(pick);
    for (let tick = 0; tick < 9; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }

    // The hold: imagery only (her tab-6 pass) — no post-burn line, no
    // Continue — with the next-night line fading in below.
    expect(screen.getByText(nextNightEmailLine(2))).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(screen.queryByText(NIGHTLY.preBurnInvitation)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Burn tonight's wish/ })).toBeNull();
  });

  it("keeps the skyline picker usable over the mounted burn scene (rework round 4)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    if (!nightlyBurn || !nightlyBurn.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={nightlyBurn} />);

    // The bug Allie hit at 375px: with the burn scene mounted, the
    // "Update my window scene" trigger was unreachable behind the tap-to-burn hit
    // area and the overlay sheet. The trigger must be clickable with the
    // scene mounted, and the open dialog must reach its options.
    fireEvent.click(screen.getByRole("button", { name: "Update my window scene" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeTruthy();

    // Choosing a view applies it: the window's aria-label carries the
    // skyline label, and the picker closes.
    fireEvent.click(screen.getByRole("button", { name: /Chicago/ }));
    await screen.findByRole("img", { name: /view of Chicago/ });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the strike-opener stage auto-picks and pins the strike", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const opener = findWalkthroughStage("strike-opener");
    if (!opener || !opener.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={opener} />);

    // The stage auto-picks on mount: the strike plays on arrival and
    // flows into the burn — the pinned frame is the gesture itself.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy();
    // The strike is mid-flight (the machine left `pick` without a tap).
    // The burn completes to the held star, as nightly-burn does — her
    // tab-6 imagery-only hold with the next-night line.
    for (let tick = 0; tick < 9; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }
    expect(screen.getByText(nextNightEmailLine(2))).toBeTruthy();
  });
});

describe("walkthrough post-burn final-night stage (OD-6)", () => {
  afterEach(cleanup);

  it("shows imagery only, with the Night 13 next-night line", () => {
    if (!postBurnFinalNight || !postBurnFinalNight.available)
      throw new Error("stage missing");
    render(<WalkthroughScreen stage={postBurnFinalNight} />);

    // The final night's post-burn state (her tab-6 pass): every line is
    // gone — the next-night line reads Night 13, the reveal email.
    expect(screen.getByText(nextNightEmailLine(13))).toBeTruthy();
    expect(screen.queryByText(NIGHTLY.remainingFinalNight)).toBeNull();
    expect(screen.queryByText(NIGHTLY.remainingTemplate)).toBeNull();
    // All twelve fires lit: the progress dots read the full count.
    expect(screen.getByRole("img", { name: "12 fires lit" })).toBeTruthy();
  });
});

describe("walkthrough magic-link sent screen (review finding 7)", () => {
  afterEach(cleanup);

  it("carries deck surface 11's two-line block and no forward control", async () => {
    if (!magicSent || !magicSent.available) throw new Error("stage missing");
    render(<WalkthroughScreen stage={magicSent} />);
    expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy();
    expect(screen.getByText(MAGIC_LINK.spamNote)).toBeTruthy();
    expect(screen.getByText(MAGIC_LINK.firstStep)).toBeTruthy();
    expect(screen.getByRole("button", { name: MAGIC_LINK.goBack })).toBeTruthy();
    // Deck rule (Dec 20 copy pass): 'Get started with your wishes' exists
    // only where it can click through to the participant's own Writing
    // Desk — no walkthrough pin can, so it is gone from the mirror too.
    expect(screen.queryByText(MAGIC_LINK.sentButton)).toBeNull();
  });
});
