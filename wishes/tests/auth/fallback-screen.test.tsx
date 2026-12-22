// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FallbackScreen, { supportLineText } from "@/components/FallbackScreen";
import { ERRORS, MAGIC_LINK } from "@/lib/copy";

/**
 * Fallback-screen tests (spec D3): the one-field screen renders the deck's
 * locked phrasing, sends a fresh key on submit, and shows the stale-key
 * line after a dead link.
 */

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("magic-link fallback screen", () => {
  it("renders the deck's locked prompt and button", () => {
    render(<FallbackScreen />);
    expect(screen.getByRole("heading", { name: MAGIC_LINK.prompt })).toBeTruthy();
    expect(screen.getByRole("button", { name: MAGIC_LINK.button })).toBeTruthy();
  });

  it("sends a fresh link on submit and confirms with the two-line block", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const user = userEvent.setup();
    render(<FallbackScreen />);
    await user.type(screen.getByLabelText(/email/i), "friend@example.com");
    await user.click(screen.getByRole("button", { name: MAGIC_LINK.button }));
    await waitFor(() => {
      expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy();
    });
    // The confirmation block's second line (Dec 20 deck sync) and the
    // spam note beneath it (Dec 21, cold-start sender reputation).
    expect(screen.getByText(MAGIC_LINK.firstStep)).toBeTruthy();
    expect(screen.getByText(MAGIC_LINK.spamNote)).toBeTruthy();
    expect(screen.getByRole("button", { name: MAGIC_LINK.goBack })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/consume",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows the stale-key line and its own prompt after a dead link", () => {
    render(<FallbackScreen staleKey />);
    expect(screen.getByText(ERRORS.expiredLink)).toBeTruthy();
    // The stale-key screen asks its own prompt (Dec 20 copy pass).
    expect(
      screen.getByRole("heading", { name: MAGIC_LINK.stalePrompt }),
    ).toBeTruthy();
  });

  it("renders the support line once in both states — no phone, no sms:", async () => {
    // Regression guard for Allie's Dec 21 no-number decision: the email is
    // the only link; no phone number or sms: URI may ever reach this DOM.
    for (const stale of [false, true]) {
      const { container, unmount } = render(<FallbackScreen staleKey={stale} />);
      const lines = Array.from(container.querySelectorAll("p")).filter(
        (node) => node.textContent === supportLineText(),
      );
      expect(lines).toHaveLength(1);
      expect(lines[0].className).toMatch(/supportLine/);
      expect(container.querySelector('a[href^="mailto:"]')).toHaveProperty(
        "textContent",
        MAGIC_LINK.supportEmail,
      );
      expect(container.innerHTML).not.toContain("sms:");
      expect(container.innerHTML).not.toContain("tel:");
      expect(container.textContent).not.toMatch(/\+?\d[\d().\s-]{8,}/);
      unmount();
    }
    // The sent state keeps the line too — it sits below the confirmation
    // block, reachable from every state of the screen.
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const user = userEvent.setup();
    render(<FallbackScreen />);
    await user.type(screen.getByLabelText(/email/i), "friend@example.com");
    await user.click(screen.getByRole("button", { name: MAGIC_LINK.button }));
    await waitFor(() => {
      expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy();
    });
    const sentLines = Array.from(
      document.querySelectorAll("p[class*=supportLine]"),
    );
    expect(sentLines).toHaveLength(1);
    expect(document.body.innerHTML).not.toContain("sms:");
    expect(document.body.innerHTML).not.toContain("tel:");
  });

  it("returns to the form from the confirmation via 'Go back'", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const user = userEvent.setup();
    render(<FallbackScreen />);
    await user.type(screen.getByLabelText(/email/i), "friend@example.com");
    await user.click(screen.getByRole("button", { name: MAGIC_LINK.button }));
    await waitFor(() => {
      expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy();
    });
    await user.click(screen.getByRole("button", { name: MAGIC_LINK.goBack }));
    // The form is back, button live again (a mis-typed address can retry).
    const button = screen.getByRole("button", {
      name: MAGIC_LINK.button,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("returns to the form when the send fails (retry path)", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    const user = userEvent.setup();
    render(<FallbackScreen />);
    await user.type(screen.getByLabelText(/email/i), "friend@example.com");
    await user.click(screen.getByRole("button", { name: MAGIC_LINK.button }));
    await waitFor(() => {
      const button = screen.getByRole("button", {
        name: MAGIC_LINK.button,
      }) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
    });
  });
});
