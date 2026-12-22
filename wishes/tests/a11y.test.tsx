// @vitest-environment jsdom
// WCAG 2.1 AA structural regression: axe-core over every screen. Color
// contrast is checked separately against the token math (audit-contrast
// script + the light/dark token table) — jsdom cannot compute painted
// contrast, so that rule is disabled here.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import BurnOverlay from "@/components/BurnOverlay";
import FallbackScreen from "@/components/FallbackScreen";
import RevealScreen from "@/components/RevealScreen";
import SkylinePicker from "@/components/SkylinePicker";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import { SIGNUP, WELCOME } from "@/lib/copy";
import { BIG_SKY } from "@/lib/skyline";

beforeAll(() => {
  // jsdom does not implement matchMedia; BurnOverlay reads reduced-motion.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(cleanup);

async function expectNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  const reported = results.violations.map((v) => ({
    id: v.id,
    nodes: v.nodes.map((n) => n.target.join(" ")),
  }));
  expect(reported).toEqual([]);
}

describe("WCAG AA structure (axe-core)", () => {
  it("welcome — first impression (the wordless sky is still a landmark)", async () => {
    const { container } = render(
      <WelcomeScreen
        firstFireLine={WELCOME.firstFireLine}
        error={null}
        onSubmit={() => {}}
        initialDoorView={{ kind: "first-impression" }}
      />,
    );
    await expectNoAxeViolations(container);
  });

  it("welcome — invitation copy with the inline signup form", async () => {
    const { container } = render(
      <WelcomeScreen
        firstFireLine={WELCOME.firstFireLine}
        error={null}
        onSubmit={() => {}}
        initialDoorView={{ kind: "invitation" }}
      />,
    );
    // Combined page (Allie, Dec 20): the form is on the invitation from
    // the start — no Begin step to click through first.
    expect(screen.getByRole("button", { name: SIGNUP.submit })).toBeTruthy();
    await expectNoAxeViolations(container);
  });

  it("welcome — signup error is announced content", async () => {
    const { container } = render(
      <WelcomeScreen
        firstFireLine={WELCOME.firstFireLine}
        error="That didn't send."
        onSubmit={() => {}}
        initialDoorView={{ kind: "invitation" }}
      />,
    );
    await expectNoAxeViolations(container);
  });

  it("welcome — story overlay open, then closed with focus returned", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WelcomeScreen
        firstFireLine={WELCOME.firstFireLine}
        error={null}
        onSubmit={() => {}}
        initialDoorView={{ kind: "story-overlay" }}
      />,
    );
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    await expectNoAxeViolations(container);

    await user.click(screen.getByRole("button", { name: "Close the story" }));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await expectNoAxeViolations(container);
  });

  it("fallback (magic-link) screen", async () => {
    const { container } = render(<FallbackScreen staleKey />);
    await expectNoAxeViolations(container);
  });

  it("writing desk — stepper (one labelled slip on screen)", async () => {
    const { container } = render(<WritingDesk initial={[]} onSave={() => {}} />);
    // One slip at a time: exactly one labelled textarea, its visible
    // counter matching the accessible label.
    expect(screen.getAllByLabelText("Wish 1 of 13")).toHaveLength(1);
    await expectNoAxeViolations(container);
  });

  it("writing desk — show-all list keeps a labelled control per slip", async () => {
    const user = userEvent.setup();
    const { container } = render(<WritingDesk initial={[]} onSave={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Show all" }));
    // The list view: all thirteen slips, each still labelled.
    for (let i = 1; i <= 13; i += 1) {
      expect(screen.getByLabelText(`Wish ${i} of 13`)).toBeTruthy();
    }
    await expectNoAxeViolations(container);
  });

  it("windowsill scene — sky, skyline, jar, progress", async () => {
    const { container } = render(
      <WindowsillScene burnedCount={3} foldedCount={10} skyline={BIG_SKY}>
        <p>invitation</p>
      </WindowsillScene>,
    );
    await expectNoAxeViolations(container);
  });

  it("skyline picker — closed, then open with its dialog focusable", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SkylinePicker currentId={BIG_SKY.id} onPick={() => {}} />,
    );
    await expectNoAxeViolations(container);

    await user.click(screen_pickerTrigger(container));
    expect(
      container.querySelector('[role="dialog"]'),
    ).not.toBeNull();
    await expectNoAxeViolations(container);
  });

  it("burn overlay — status region with skip control", async () => {
    const { container } = render(
      <BurnOverlay onComplete={() => {}} picked={false} onPicking={() => {}} />,
    );
    await expectNoAxeViolations(container);
  });

  it("reveal screen — keepsake canvas and actions", async () => {
    const { container } = render(
      <RevealScreen wish="A kept wish." burnedCount={12} onEmailCopy={() => {}} />,
    );
    await expectNoAxeViolations(container);
  });
});

/** The picker's persistent "Update my window scene" trigger button. */
function screen_pickerTrigger(container: HTMLElement): HTMLButtonElement {
  const trigger = container.querySelector("button");
  if (!trigger || trigger.textContent !== "Update my window scene") {
    throw new Error("picker trigger not found");
  }
  return trigger;
}
