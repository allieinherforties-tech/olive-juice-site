// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import WindowsillScene from "@/components/WindowsillScene";
import { BIG_SKY, resolveSkyline } from "@/lib/skyline";
import { emptyState } from "@/lib/ritual";
import { LocalStorageRitualStore } from "@/lib/store";

/**
 * The correction flow (spec D5): the surface-13 "Not my view" control opens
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
    const cityClass = cityContainer.querySelector('[class*="skyline"]');
    expect(cityClass).toBeTruthy();
    expect(cityClass!.querySelectorAll("span").length).toBeGreaterThan(0);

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
    render(
      <WindowsillScene
        burnedCount={2}
        foldedCount={10}
        skyline={resolveSkyline("us-seattle")}
      />,
    );
    expect(
      screen.getByRole("img", { name: /view of Seattle$/ }),
    ).toBeTruthy();
  });
});

describe("Not my view correction flow", () => {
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

    await user.click(screen.getByRole("button", { name: "Not my view" }));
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
        skyline={resolveSkyline("us-denver")}
        onCityPick={onCityPick}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Not my view" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("button", { name: /Denver/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await user.click(
      within(dialog).getByRole("button", { name: "Close the picker" }),
    );
    expect(onCityPick).not.toHaveBeenCalled();
  });
});

describe("correction persists", () => {
  it("stores the picked city key through the store seam", () => {
    const store = new LocalStorageRitualStore("wishes-13/test");
    const state = { ...emptyState(), cityKey: BIG_SKY.id };
    store.save(state);
    // The page's onCityPick does exactly this: spread + overwrite.
    store.save({ ...state, cityKey: "us-chicago" });
    expect(store.load()?.cityKey).toBe("us-chicago");
  });
});
