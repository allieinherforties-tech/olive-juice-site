// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import WindowsillScene from "@/components/WindowsillScene";
import { BIG_SKY, resolveSkyline } from "@/lib/skyline";
import { emptyState } from "@/lib/ritual";
import { ApiRitualStore } from "@/lib/store";

/**
 * The correction flow (spec D5): the surface-13 "Update my window scene" control opens
 * the one-tap picker; a pick persists through the store and re-keys the view.
 */

describe("WindowsillScene skyline", () => {
  afterEach(cleanup);

  it("renders the city silhouette for a keyed view and none for Big Sky", () => {
    const { container: cityContainer } = render(
      <WindowsillScene
        burnedCount={3}
        foldedCount={9}
        skyline={resolveSkyline("us-new-york")}
      />,
    );
    // NYC is a landmark row (OD-3): its silhouette is the SVG layer.
    const citySvg = cityContainer.querySelector("svg");
    expect(citySvg).toBeTruthy();
    expect(citySvg!.querySelectorAll("path").length).toBeGreaterThan(0);

    cleanup();

    const { container: skyContainer } = render(
      <WindowsillScene
        burnedCount={3}
        foldedCount={9}
        skyline={BIG_SKY}
      />,
    );
    expect(skyContainer.querySelector('[class*="skyline"]')).toBeNull();
  });

  it("names the resolved view in the window's accessible label", () => {
    // Los Angeles: a remaining landmark row (Boston/Seattle/Denver/Austin
    // left the picker in the Dec 20 copy pass).
    render(
      <WindowsillScene
        burnedCount={2}
        foldedCount={10}
        skyline={resolveSkyline("us-los-angeles")}
      />,
    );
    expect(
      screen.getByRole("img", { name: /view of Los Angeles$/ }),
    ).toBeTruthy();
  });
});

describe("Update my window scene correction flow", () => {
  afterEach(cleanup);

  it("opens the picker and applies a one-tap pick", async () => {
    const user = userEvent.setup();
    const onCityPick = vi.fn();
    render(
      <WindowsillScene
        burnedCount={1}
        foldedCount={11}
        skyline={BIG_SKY}
        onCityPick={onCityPick}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Update my window scene" }));
    const dialog = screen.getByRole("dialog", {
      name: "Pick the view from your window",
    });
    expect(dialog).toBeTruthy();

    await user.click(
      within(dialog).getByRole("button", { name: /^Chicago$/ }),
    );
    expect(onCityPick).toHaveBeenCalledWith("us-chicago");
    // One tap: the picker closes after the pick.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("marks the current view and closes without a pick", async () => {
    const user = userEvent.setup();
    const onCityPick = vi.fn();
    render(
      <WindowsillScene
        burnedCount={1}
        foldedCount={11}
        skyline={resolveSkyline("us-madison")}
        onCityPick={onCityPick}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Update my window scene" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("button", { name: /Madison/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await user.click(
      within(dialog).getByRole("button", { name: "Close the picker" }),
    );
    expect(onCityPick).not.toHaveBeenCalled();
  });
});

describe("correction persists", () => {
  it("sends the picked city key through the server-backed store seam", async () => {
    // D3 replaced the localStorage store with ApiRitualStore: the
    // correction reaches the server (participants.city_key), never a
    // device-local copy. The client contract is: PUT carries the new key.
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ state: null }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const store = new ApiRitualStore();
      const state = { ...emptyState(), cityKey: BIG_SKY.id };
      await store.save({ ...state, cityKey: "us-chicago" });
      const body = JSON.parse(String(calls[0].init.body)!) as {
        state: { cityKey?: string };
      };
      expect(body.state.cityKey).toBe("us-chicago");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
