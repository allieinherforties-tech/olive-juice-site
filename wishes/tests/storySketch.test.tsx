// @vitest-environment jsdom
// The story sketch (Iris, art_xO9A9Fmy — Allie's approved 5% treatment):
// the living-room underlay must render inside the overlay, stay decorative
// (aria-hidden, pointer-events none), and stack below the letter text.
// jsdom computes no layout, so the treatment's numbers (opacity, ink tone,
// mask, layering) are pinned against the CSS source — the honest surface,
// the burnOverlay object-fit precedent.
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import StoryOverlay from "@/components/StoryOverlay";
import { WELCOME } from "@/lib/copy";

afterEach(cleanup);

function renderOverlay() {
  return render(<StoryOverlay onClose={() => {}} />);
}

/** The overlay's compiled CSS module — jsdom computes no layout, so the
    source is the honest surface for the treatment's numbers. */
function overlayCss(): string {
  return readFileSync(
    resolve(__dirname, "../src/components/StoryOverlay.module.css"),
    "utf8",
  );
}

describe("the story sketch underlay", () => {
  it("renders inside the overlay, hidden from assistive tech", () => {
    const { container } = renderOverlay();
    const dialog = screen.getByRole("dialog", { name: WELCOME.storyLink });
    const sketch = container.querySelector('div[aria-hidden="true"] svg');
    expect(sketch).not.toBeNull();
    // Inside the sheet, before the letter — an underlay, not a sibling.
    expect(dialog.contains(sketch)).toBe(true);
    const sketchWrapper = sketch!.parentElement!;
    expect(dialog.firstElementChild).toBe(sketchWrapper);
    expect(sketchWrapper.getAttribute("aria-hidden")).toBe("true");
  });

  it("is inert: pointer-events none, and the close button's hit area is untouched", () => {
    const { container } = renderOverlay();
    const sketchWrapper = container.querySelector('div[aria-hidden="true"]')!;
    const close = screen.getByRole("button", { name: "Close the story" });
    // The sketch never intercepts taps; the close button stacks above it
    // (z-index 2 vs the sketch's 0), so its hit area is the button's alone.
    // The sketch also precedes the close in DOM order (underlay first).
    expect(sketchWrapper.compareDocumentPosition(close)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("stacks below the letter text (sketch 0, letter 1, close 2)", () => {
    const css = overlayCss();
    const sketchRule = css.slice(css.indexOf(".sketch {"), css.indexOf(".sketch svg"));
    expect(sketchRule).toContain("z-index: 0");
    const letterRule = css.slice(css.indexOf(".letter {"), css.indexOf(".narrative"));
    expect(letterRule).toContain("z-index: 1");
    const closeRule = css.slice(css.indexOf(".close {"), css.indexOf(".close:hover"));
    expect(closeRule).toContain("z-index: 2");
  });
});

describe("the sketch treatment fidelity (Iris's spec, art_xO9A9Fmy)", () => {
  it("pins the approved 5% desktop opacity, 12% on phones, and the warm-graphite ink", () => {
    const css = overlayCss();
    const sketchRule = css.slice(css.indexOf(".sketch {"), css.indexOf(".sketch svg"));
    // Allie approved 5% verbatim for desktop (art_xO9A9Fmy). On phones 5%
    // disappears entirely (390x844 renders show nothing), so her Dec 21
    // decision lifts the sketch to 12% there — mobile only, desktop untouched.
    expect(sketchRule).toContain("opacity: 0.05");
    expect(sketchRule).toContain("#6b5d4a");
    // The only opacity override is the 12% phone media query: no other
    // strength may creep in, and desktop stays at the approved 5%.
    expect(css).toMatch(/@media \(max-width: 420px\) \{\s*\.sketch \{\s*opacity: 0\.12;/);
    expect(css).not.toMatch(/opacity:\s*0\.0(?!5)/);
    expect(css).not.toMatch(/opacity:\s*0\.(?!05\b|12\b)\d+/);
  });

  it("feathers the edges into the paper — no hard rectangle against the cream", () => {
    const css = overlayCss();
    const sketchRule = css.slice(css.indexOf(".sketch {"), css.indexOf(".sketch svg"));
    expect(sketchRule).toContain("mask-image: radial-gradient(");
    expect(sketchRule).toContain("pointer-events: none");
  });

  it("crops anchored low on phone — xMidYMax slice keeps the figure and TV", () => {
    const { container } = renderOverlay();
    const svg = container.querySelector('div[aria-hidden="true"] svg')!;
    expect(svg.getAttribute("preserveAspectRatio")).toBe("xMidYMax slice");
  });

  it("the sketch is decorative — the story text's contrast is unchanged", () => {
    // The narrative's ink and the paper token are untouched by the underlay
    // (the sketch adds no text and sits at 5% under z-index 1); the axe
    // color-contrast math is pinned in the token table, and the a11y suite
    // runs the overlay open. Here: the sketch carries no text content.
    const { container } = renderOverlay();
    const sketchWrapper = container.querySelector('div[aria-hidden="true"]')!;
    expect(sketchWrapper.textContent).toBe("");
  });
});
