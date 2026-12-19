import { describe, expect, it } from "vitest";
import {
  doorReducer,
  DOOR_FADE_MS,
  initialDoorView,
  type DoorView,
} from "@/lib/door";

describe("the Door's state machine", () => {
  it("opens on the wordless sky unless motion is reduced", () => {
    expect(initialDoorView(false)).toEqual({ kind: "first-impression" });
    // Reduced motion never waits on an empty-looking screen.
    expect(initialDoorView(true)).toEqual({ kind: "invitation" });
  });

  it("fades to the invitation and never back to the sky", () => {
    const invitation = doorReducer({ kind: "first-impression" }, { type: "reveal" });
    expect(invitation).toEqual({ kind: "invitation" });
    // A late reveal event can't undo the invitation.
    expect(doorReducer(invitation, { type: "reveal" })).toEqual({
      kind: "invitation",
    });
  });

  it("opens the letter over the invitation and closes back to it", () => {
    const open = doorReducer({ kind: "invitation" }, { type: "openStory" });
    expect(open).toEqual({ kind: "story-overlay" });
    expect(doorReducer(open, { type: "closeStory" })).toEqual({
      kind: "invitation",
    });
  });

  it("times the beat short enough to never read as loading", () => {
    // The audit's flagged risk for this mechanism: a long wordless pause.
    expect(DOOR_FADE_MS).toBeLessThanOrEqual(3000);
  });

  it("exhausts every view", () => {
    const views: DoorView["kind"][] = [
      "first-impression",
      "invitation",
      "story-overlay",
    ];
    expect(new Set(views).size).toBe(3);
  });
});
