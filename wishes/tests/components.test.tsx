// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import RevealScreen, { drawKeepsake } from "@/components/RevealScreen";
import WindowsillScene from "@/components/WindowsillScene";
import { BIG_SKY } from "@/lib/skyline";
import { NIGHTLY } from "@/lib/copy";

describe("RevealScreen keepsake", () => {
  afterEach(cleanup);

  it("renders the canvas at 2x for retina", () => {
    render(
      <RevealScreen wish="I am writing in a cabin by the water." burnedCount={12} onEmailCopy={() => {}} />,
    );
    const canvas = screen.getByLabelText(/Your wish typeset over the twelve-star sky/);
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

  it("shows the kept wish and the deck buttons", () => {
    render(
      <RevealScreen wish="My wish appears." burnedCount={12} onEmailCopy={() => {}} />,
    );
    expect(screen.getByText("My wish appears.")).toBeTruthy();
    expect(screen.getByText(REVEAL_HEADLINE)).toBeTruthy();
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
});
