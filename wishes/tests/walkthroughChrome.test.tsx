// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import WalkthroughChrome from "@/components/walkthrough/WalkthroughChrome";
import WalkthroughIndex from "@/app/walkthrough/page";

// Allie, Dec 21: "this should never be live for users" — the staging
// banner ("Staging walkthrough … nothing here is real") rendered in the
// walkthrough footer on production and overlapped the reveal screen's
// keepsake export button. These tests pin the fix: the chrome is
// claim-free, in any environment (the component has no env branch, so
// production mode renders exactly this markup).

describe("walkthrough chrome (claim-free footer, Allie Dec 21)", () => {
  afterEach(cleanup);

  it("renders no staging claim in production mode", () => {
    render(<WalkthroughChrome />);
    expect(screen.queryByText(/staging walkthrough/i)).toBeNull();
    expect(screen.queryByText(/nothing here is real/i)).toBeNull();
  });

  it("keeps the back link as the only footer content", () => {
    // Structural guard for the overlap: a single-line bar fits the
    // page's 64px bottom reserve. The old banner wrapped at 390px,
    // pushed the fixed bar past the reserve, and covered the export
    // button — any second footer element must re-justify the reserve.
    const { container } = render(<WalkthroughChrome />);
    const chrome = container.firstElementChild as HTMLElement;
    expect(chrome.childElementCount).toBe(1);
    const back = screen.getByRole("link", { name: "← Walkthrough index" });
    expect(back.getAttribute("href")).toBe("/walkthrough");
  });

  it("renders no staging claim on the index page", () => {
    // The index is the one walkthrough surface outside the shared
    // chrome; it carried its own "Staging only — this page does not
    // exist in production." line until the same Dec 21 removal.
    const previous = process.env.BURN_PREVIEW;
    process.env.BURN_PREVIEW = "1";
    try {
      render(<WalkthroughIndex />);
      expect(screen.queryByText(/staging only/i)).toBeNull();
      expect(screen.queryByText(/does not exist in production/i)).toBeNull();
      // The index itself stays usable: stage links still render.
      expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
    } finally {
      if (previous === undefined) delete process.env.BURN_PREVIEW;
      else process.env.BURN_PREVIEW = previous;
    }
  });
});
