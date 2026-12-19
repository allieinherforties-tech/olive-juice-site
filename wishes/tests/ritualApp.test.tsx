// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import RitualApp from "@/components/RitualApp";
import type { RitualState } from "@/lib/ritual";
import { NIGHTLY, CATCH_UP } from "@/lib/copy";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // jsdom's location persists across tests; a ?night left by an earlier
  // case would seed the next one's override.
  window.history.replaceState(null, "", "/");
});

/** A sealed bowl: thirteen wishes folded, none burned yet. */
function sealedState(burnedOrdinals: number[] = []): RitualState {
  return {
    firstName: "Allie",
    wishes: Array.from({ length: 13 }, (_, i) => ({
      ordinal: i + 1,
      content: i + 1 === 13 ? "The kept one." : `Wish ${i + 1}.`,
      status: "sealed" as const,
    })),
    sealedAt: new Date().toISOString(),
    burnedOrdinals,
    revealedOrdinal: null,
    cityKey: null,
  };
}

function stubStore(state: RitualState | null): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ state }, { status: state ? 200 : 401 }),
    ),
  );
}

describe("RitualApp burn preview gate", () => {
  it("with the flag off, a leaked ?night=13 changes nothing (fail closed)", async () => {
    window.history.replaceState(null, "", "/?night=13");
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);
    // Real clock at test time is night 0 or earlier: a sealed bowl on the
    // on-pace path shows the nightly burn invitation — not night 13's
    // catch-up state, and never the preview bar.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: NIGHTLY.burnButton })).toBeTruthy(),
    );
    expect(screen.queryByText(/Preview · night/)).toBeNull();
    expect(screen.queryByRole("group", { name: "Burn preview controls" })).toBeNull();
  });

  it("with the flag on, ?night=13 with no burns shows the catch-up state and the stepper", async () => {
    window.history.replaceState(null, "", "/?night=13");
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    await waitFor(() =>
      expect(screen.getByText(CATCH_UP.oneMissed)).toBeTruthy(),
    );
    expect(screen.getByText(/Preview · night 13 of 13/)).toBeTruthy();
  });

  it("the stepper walks the nights and 'now' returns to the real clock", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    const later = await screen.findByRole("button", {
      name: "Preview a later night",
    });
    // Today the real clock sits before the first fire (night −1); two
    // steps reach night 1.
    await user.click(later);
    expect(screen.getByText(/Preview · night 0 of 13/)).toBeTruthy();
    await user.click(later);
    expect(screen.getByText(/Preview · night 1 of 13/)).toBeTruthy();
    // The override mirrors into the URL so a refresh keeps the night.
    expect(window.location.search).toContain("night=1");
    await user.click(screen.getByRole("button", { name: "Back to the real night" }));
    // The bar stays mounted (preview mode is on), but the override is gone:
    // the label rides the real clock again and the URL loses the param.
    expect(window.location.search).not.toContain("night=");
    expect(screen.queryByText(/night 1 of 13/)).toBeNull();
  });
});
