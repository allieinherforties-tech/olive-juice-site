// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NightMachine from "@/components/NightMachine";
import { DELETE_FLOW } from "@/lib/copy";

/**
 * The two-step Start fresh (OD-7 D2): the first tap only arms a confirm
 * state that names the cost; cancel or blur disarms; nothing is sent
 * until the second tap.
 */

function renderMachine(freshing = false) {
  const onStartFresh = vi.fn();
  const onStep = vi.fn();
  const onNow = vi.fn();
  render(
    <NightMachine
      night={5}
      folded={13}
      stars={4}
      onStep={onStep}
      onNow={onNow}
      onStartFresh={onStartFresh}
      freshing={freshing}
    />,
  );
  return { onStartFresh, onStep, onNow };
}

function startFreshButton(): HTMLElement {
  return screen.getByRole("button", {
    name: "Start fresh: clear this account's ritual state and return to the welcome",
  });
}

afterEach(() => cleanup());

describe("the two-step Start fresh (OD-7 D2)", () => {
  it("the first tap arms the confirm state and sends nothing", async () => {
    const { onStartFresh } = renderMachine();
    await userEvent.click(startFreshButton());

    // The cost is on screen before any confirm is possible — verbatim.
    expect(screen.getByRole("note").textContent).toBe(
      DELETE_FLOW.confirmation,
    );
    // The confirm button's visible label is the cost-accepting copy (its
    // accessible name stays the Start-fresh aria-label).
    expect(startFreshButton().textContent).toBe(DELETE_FLOW.confirmButton);
    expect(screen.getByRole("button", { name: DELETE_FLOW.cancelButton }));
    expect(onStartFresh).not.toHaveBeenCalled();
  });

  it("the second tap fires exactly once", async () => {
    const { onStartFresh } = renderMachine();
    const user = userEvent.setup();
    await user.click(startFreshButton());
    await user.click(startFreshButton());
    expect(onStartFresh).toHaveBeenCalledTimes(1);
  });

  it("cancel disarms and leaves everything untouched", async () => {
    const { onStartFresh } = renderMachine();
    const user = userEvent.setup();
    await user.click(startFreshButton());
    await user.click(screen.getByRole("button", { name: DELETE_FLOW.cancelButton }));

    // Back to idle: the entry button reads itself again, the confirm
    // state is gone, and no network call ever happened.
    expect(screen.queryByText(DELETE_FLOW.confirmation)).toBeNull();
    expect(startFreshButton().textContent).toBe("Start fresh");
    expect(onStartFresh).not.toHaveBeenCalled();
  });

  it("a blur out of the machine disarms", async () => {
    renderMachine();
    await userEvent.click(startFreshButton());
    expect(screen.getByRole("note")).toBeTruthy();

    // Focus leaves to the page (relatedTarget null — jsdom's body blur).
    fireEvent.blur(screen.getByRole("group", { name: "Night machine controls" }));
    expect(screen.queryByText(DELETE_FLOW.confirmation)).toBeNull();
  });

  it("a blur to a control inside the machine keeps it armed", async () => {
    renderMachine();
    await userEvent.click(startFreshButton());
    const bar = screen.getByRole("group", { name: "Night machine controls" });
    // The cancel button is inside the machine — focus moving there is
    // not a blur OUT, and the cost copy stays up.
    fireEvent.blur(bar, {
      relatedTarget: screen.getByRole("button", { name: DELETE_FLOW.cancelButton }),
    });
    expect(screen.getByRole("note")).toBeTruthy();
  });

  it("the armed machine cycles: cancel, then arm and fire", async () => {
    const { onStartFresh } = renderMachine();
    const user = userEvent.setup();
    await user.click(startFreshButton());
    await user.click(screen.getByRole("button", { name: DELETE_FLOW.cancelButton }));
    await user.click(startFreshButton());
    await user.click(startFreshButton());
    expect(onStartFresh).toHaveBeenCalledTimes(1);
  });
});
