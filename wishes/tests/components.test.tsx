// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import RevealScreen, { drawKeepsake } from "@/components/RevealScreen";
import WindowsillScene, {
  slipTapLabel,
  slipPileSlot,
  slipVariation,
} from "@/components/WindowsillScene";
import FallbackScreen from "@/components/FallbackScreen";
import { BIG_SKY, SKYLINES } from "@/lib/skyline";
import { ERRORS, NIGHTLY } from "@/lib/copy";

describe("RevealScreen keepsake", () => {
  afterEach(cleanup);

  it("renders the canvas at 2x for retina", () => {
    render(
      <RevealScreen wish="I am writing in a cabin by the water." burnedCount={12} onEmailCopy={() => {}} />,
    );
    const canvas = screen.getByLabelText(/Your wish, in violet ink over the twelve-star sky/);
    expect(canvas.getAttribute("width")).toBe("960"); // 480 × 2
    expect(canvas.getAttribute("height")).toBe("1200"); // 600 × 2
  });

  it("drawKeepsake scales the context by exactly 2", () => {
    const calls: Record<string, number> = {};
    const ctx = {
      save: () => {},
      restore: () => {},
      scale: (x: number) => {
        calls.scale = x;
      },
      fillRect: () => {},
      fillText: () => {},
      measureText: () => ({ width: 100 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
    } as unknown as CanvasRenderingContext2D;
    drawKeepsake(ctx, "A kept wish.", 12);
    expect(calls.scale).toBe(2);
  });

  it("greets with the headline and lets the keepsake hold the words", () => {
    render(
      <RevealScreen wish="My wish appears." burnedCount={12} onEmailCopy={() => {}} />,
    );
    // Punch item 9 (Moreno 12): the wish text rendered twice in one
    // viewport before the sweep; now the canvas is its single home —
    // visual in the image, spoken in the accessible name.
    expect(
      screen.getByLabelText("Your wish, in violet ink over the twelve-star sky: My wish appears."),
    ).toBeTruthy();
    expect(screen.getByText(REVEAL_HEADLINE)).toBeTruthy();
    expect(screen.queryByText("My wish appears.")).toBeNull();
  });
});

const REVEAL_HEADLINE = "This one's yours.";

describe("WindowsillScene", () => {
  afterEach(cleanup);

  it("renders one star per burned wish and the folded slips", () => {
    render(
      <WindowsillScene burnedCount={3} foldedCount={10} skyline={BIG_SKY}>
        <p>{NIGHTLY.preBurnInvitation}</p>
      </WindowsillScene>,
    );
    expect(screen.getByRole("img", { name: /3 stars/ })).toBeTruthy();
    expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy();
  });

  it("announces the Big Sky fallback view", () => {
    render(
      <WindowsillScene burnedCount={0} foldedCount={13} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    expect(screen.getByRole("img", { name: /Big Sky, Montana/ })).toBeTruthy();
  });

  it("renders the rest-state dot field and NO formed stars before any night is lived (Allie, Dec 20)", () => {
    // The blocker: a cold-loaded participant who has lived no nights yet
    // must see a faint dot field that reads as a night sky — never formed
    // four-point stars, never a bare empty sky.
    const { container } = render(
      <WindowsillScene burnedCount={0} foldedCount={13} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    const spans = [...container.querySelectorAll("span")];
    // Case matters: hashed module names keep it, and "protoStar" contains
    // "Star" (capital S) — so a lowercase /star/ matches formed stars only.
    const formed = spans.filter(
      (el) => /star/.test(el.className) && !/proto/i.test(el.className),
    );
    const dots = spans.filter((el) => /proto/i.test(el.className));
    expect(formed).toHaveLength(0);
    expect(dots.length).toBeGreaterThanOrEqual(30); // a field, not a scattering
    dots.forEach((el) => {
      // Dots are empty spans — the ✦ glyph belongs to formed stars only.
      expect(el.textContent).toBe("");
    });
  });

  it("layers formed stars over the dot field once nights are lived", () => {
    const { container } = render(
      <WindowsillScene burnedCount={3} foldedCount={10} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    const spans = [...container.querySelectorAll("span")];
    const formed = spans.filter(
      (el) => /star/.test(el.className) && !/proto/i.test(el.className),
    );
    const dots = spans.filter((el) => /proto/i.test(el.className));
    expect(formed).toHaveLength(3);
    expect(dots.length).toBeGreaterThanOrEqual(30);
    formed.forEach((el) => expect(el.textContent).toBe("✦"));
  });

  it("varies the folded slips — deterministic tilt, sink, tone (review finding 2)", () => {
    // The keyboard-effect root cause: identical spans, transform none,
    // pure --paper. Every slip now carries its own pose, and the pose
    // matches the pure helper (hydration must not drift).
    const { container } = render(
      <WindowsillScene burnedCount={0} foldedCount={13} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    const slips = [...container.querySelectorAll("span")].filter((el) =>
      /slip/.test(el.className),
    );
    expect(slips).toHaveLength(13);

    const tilts = slips.map((el) => el.style.getPropertyValue("--tilt"));
    expect(new Set(tilts).size).toBeGreaterThan(6); // genuinely varied
    slips.forEach((el, i) => {
      const { tilt, sink, scale, tone } = slipVariation(i);
      // Pinned to the rework's deltas (Allie round 3, the mock's tumbled
      // pile): tilt ±24°, sink ±10px, scale 0.8–1.15×.
      expect(tilt).toBeGreaterThanOrEqual(-24);
      expect(tilt).toBeLessThanOrEqual(24);
      expect(sink).toBeGreaterThanOrEqual(-10);
      expect(sink).toBeLessThanOrEqual(10);
      expect(scale).toBeGreaterThanOrEqual(0.8);
      expect(scale).toBeLessThanOrEqual(1.15);
      expect(el.style.getPropertyValue("--tilt")).toBe(`${tilt}deg`);
      expect(el.style.getPropertyValue("--sink")).toBe(`${sink}px`);
      expect(el.style.getPropertyValue("--slip-scale")).toBe(`${scale}`);
      expect(el.style.getPropertyValue("--paper-tone")).toBe(tone);
      // Warm paper, not pure white.
      expect(tone.toLowerCase()).not.toBe("#ffffff");
    });
  });

  it("settles the slips into a deterministic floor pile (Dec 20 walkthrough)", () => {
    // The flex-wrap pile read as two arranged mid-jar columns; each slip
    // now owns a fixed slot on the jar's floor. Slot i is a pure function
    // of i: burning the top slip never moves the rest, and server and
    // client render the same pile (hydration must not drift).
    expect(slipPileSlot(4)).toEqual(slipPileSlot(4));
    for (let i = 0; i < 13; i++) {
      const { left, bottom, z } = slipPileSlot(i);
      // Inside the glass (184px wide jar, 34px slip) with room for the
      // widest tilt, and resting on the floor — never floating mid-jar.
      expect(left).toBeGreaterThanOrEqual(10);
      expect(left).toBeLessThanOrEqual(184 - 34 - 10);
      expect(bottom).toBeGreaterThanOrEqual(10);
      expect(bottom).toBeLessThanOrEqual(80);
      // Floor slips underneath, the crown on top.
      expect(z).toBe(i + 1);
    }
    // Rows rise with the index: the pile grows from the floor up.
    expect(slipPileSlot(12).bottom).toBeGreaterThan(slipPileSlot(0).bottom);
    expect(slipPileSlot(11).bottom).toBeGreaterThan(slipPileSlot(4).bottom);
  });

  it("arms the pick pile onto the same floor slots as the unarmed pile (Dec 21 regression)", () => {
    // Regression (Dec 21): the armed jar wrapped each slip in a
    // button.slipTap, which re-entered the flex-wrap flow as a 46px-wide
    // item — the pile spread into loose mid-jar columns again, exactly
    // the pre-#89 arrangement, while the unarmed jar piled correctly.
    // The armed buttons must carry the SAME slot vars as the unarmed
    // slips: same floor pile, tap targets unchanged in position. On this
    // branch the keeper (slip 13) is never a tap target, so the armed
    // jar renders 12 buttons — slips 0..11 — and the keeper stays a
    // plain slip in its crown slot.
    const unarmed = render(
      <WindowsillScene burnedCount={0} foldedCount={13} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    const armed = render(
      <WindowsillScene
        burnedCount={0}
        foldedCount={13}
        skyline={BIG_SKY}
        canTapWish
        onTapWish={() => {}}
      >
        <></>
      </WindowsillScene>,
    );
    // CSS-module class names are hashed in the test env — match by
    // substring, as the other tests here do. The armed jar's only
    // buttons are the slip taps; the unarmed jar's only spans with a
    // slip class are the pile slips.
    const armedButtons = armed.container.querySelectorAll(
      "button[class*='slipTap']",
    ) as NodeListOf<HTMLElement>;
    expect(armedButtons.length).toBe(12);
    armedButtons.forEach((btn, i) => {
      const slot = slipPileSlot(i);
      // The button carries the slot its slip settled into — the same
      // geometry the unarmed pile renders at index i.
      expect(btn.style.getPropertyValue("--pile-x")).toBe(`${slot.left}px`);
      expect(btn.style.getPropertyValue("--pile-y")).toBe(`${slot.bottom}px`);
      expect(btn.style.getPropertyValue("--pile-z")).toBe(`${slot.z}`);
      // And the visual slip inside keeps its varied pose (the slot
      // lives on the button; the inner span is static, per the fix).
      const inner = btn.querySelector("span");
      expect(inner).not.toBeNull();
      expect(inner!.style.getPropertyValue("--tilt")).not.toBe("");
    });
    // The unarmed pile renders the identical slots — one pile, two paths.
    const unarmedSlips = unarmed.container.querySelectorAll(
      "span[class*='slip']",
    ) as NodeListOf<HTMLElement>;
    expect(unarmedSlips.length).toBe(13);
    for (let i = 0; i < 13; i++) {
      const slot = slipPileSlot(i);
      // Slips 0..11 are armed buttons with the same slots as the unarmed
      // pile; the keeper (slip 12) stays a plain slip, asserted below.
      if (i < 12) {
        expect(unarmedSlips[i].style.getPropertyValue("--pile-x")).toBe(
          armedButtons[i].style.getPropertyValue("--pile-x"),
        );
        expect(`${slot.left}px`).toBe(
          armedButtons[i].style.getPropertyValue("--pile-x"),
        );
      }
    }
    // The keeper: a plain slip (no button), carrying the crown slot.
    expect(unarmedSlips[12].style.getPropertyValue("--pile-x")).toBe(
      `${slipPileSlot(12).left}px`,
    );
    cleanup();
  });

  it("names each slip button with its pile position, never its content (PR #74 follow-up)", () => {
    // The corrected jar: 13 folded (the keeper's slip visible), 12
    // tappable — the pile's last slip never burns, so it is never a
    // tap target (Allie's QA rule: a tap that would be refused is
    // never offered).
    const { container } = render(
      <WindowsillScene
        burnedCount={0}
        foldedCount={13}
        skyline={BIG_SKY}
        canTapWish
        onTapWish={() => {}}
      >
        <></>
      </WindowsillScene>,
    );
    const first = container.querySelector('button[aria-label*="slip 1 of 12"]');
    const last = container.querySelector('button[aria-label*="slip 12 of 12"]');
    expect(first).not.toBeNull();
    expect(last).not.toBeNull();
    // Positional, never content-based: every name starts from the shared
    // stem and ends in the pile position — no label can leak a wish.
    container.querySelectorAll("button[aria-label]").forEach((el, i) => {
      expect(el.getAttribute("aria-label")).toBe(slipTapLabel(i, 12));
    });
    // Twelve tap targets, one plain slip: the keeper stays folded and
    // untappable.
    expect(container.querySelectorAll("button[aria-label^=\"Burn tonight's wish\"]")).toHaveLength(12);
  });

  it("renders the landmark SVG layer for a landmark city and bars for a bar city (OD-3)", () => {
    const nyc = SKYLINES.find((s) => s.id === "us-new-york")!;
    const { container: landmarkContainer } = render(
      <WindowsillScene burnedCount={0} foldedCount={12} skyline={nyc}>
        <></>
      </WindowsillScene>,
    );
    // The SVG layer renders, filled with the skyline token; no bars.
    const svg = landmarkContainer.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute("viewBox")).toBe("0 0 560 100");
    expect(svg!.querySelectorAll("path").length).toBeGreaterThan(3);
    expect(landmarkContainer.querySelectorAll("[class*=building]").length).toBe(0);

    const chicago = SKYLINES.find((s) => s.id === "us-chicago")!;
    const { container: barContainer } = render(
      <WindowsillScene burnedCount={0} foldedCount={12} skyline={chicago}>
        <></>
      </WindowsillScene>,
    );
    // Bars remain the fallback; no SVG layer.
    expect(barContainer.querySelector("svg")).toBeNull();
    expect(barContainer.querySelectorAll("[class*=building]").length).toBe(
      chicago.silhouette.length,
    );
  });

  it("stands the candle unlit while a burn is pending, lighting it after (the opener's fire)", () => {
    // Allie, Dec 19: the lit candle read confusing — the spark is the
    // point. Pre-burn the scene candle shows a charred wick and no flame;
    // the fire is born at the strike, and the scene candle lights when
    // the burn completes (the post-burn hold).
    const { container, rerender } = render(
      <WindowsillScene burnedCount={0} foldedCount={12} skyline={BIG_SKY} candleUnlit>
        <></>
      </WindowsillScene>,
    );
    expect(container.innerHTML).toMatch(/candleUnlit/);
    expect(container.querySelector("svg") ?? container.querySelector("span[class*=flame]")).toBeNull();
    // After the burn: the class goes, the living flame returns.
    rerender(
      <WindowsillScene burnedCount={1} foldedCount={11} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    expect(container.innerHTML).not.toMatch(/candleUnlit/);
  });

  it("dims the scene candle while a slip burns, restoring it after (review finding 1)", () => {
    // Two flames at once contradicted the ritual's own logic: the candle
    // is the only fire. While burning, the scene candle's living flame
    // (the shared RitualFlame) goes dormant.
    const { container, rerender } = render(
      <WindowsillScene
        burnedCount={0}
        foldedCount={12}
        skyline={BIG_SKY}
        candleDormant
      >
        <></>
      </WindowsillScene>,
    );
    expect(container.innerHTML).toMatch(/dormant/);
    // The overlay leaves at star landing: the class goes with it.
    rerender(
      <WindowsillScene burnedCount={0} foldedCount={12} skyline={BIG_SKY}>
        <></>
      </WindowsillScene>,
    );
    expect(container.innerHTML).not.toMatch(/dormant/);
  });
});

describe("FallbackScreen (magic link)", () => {
  afterEach(cleanup);

  it("lets the prompt lead and demotes the stale-key reason (review finding 8)", () => {
    const { container } = render(<FallbackScreen staleKey />);
    const heading = container.querySelector("h1");
    const note = screen.getByText(ERRORS.expiredLink);
    expect(heading).toBeTruthy();
    // The reason follows the heading — not the other way around.
    expect(
      heading!.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(note.className).toMatch(/staleNote/);
  });
});
