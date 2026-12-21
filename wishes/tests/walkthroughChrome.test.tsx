// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import WalkthroughChrome from "@/components/walkthrough/WalkthroughChrome";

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
});
