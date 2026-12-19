/**
 * The Door's views (OD-4, PR A): the sky stands alone for a first
 * impression, the invitation fades in on top of it, and the story
 * overlay is the invitation with the letter open. Pure and clock-free
 * per the ritual.ts convention — the component supplies the timer.
 */

/**
 * `story-overlay` renders the invitation with the letter open; the
 * invitation copy stays mounted beneath the sheet so closing never
 * remounts the screen.
 */
export type DoorView =
  | { kind: "first-impression" }
  | { kind: "invitation" }
  | { kind: "story-overlay" };

/** How long the sky stands alone before the invitation fades in. */
export const DOOR_FADE_MS = 2500;

export type DoorAction =
  /** The beat ended: timer expired, or the first tap/scroll/key skipped it. */
  | { type: "reveal" }
  | { type: "openStory" }
  | { type: "closeStory" };

export function doorReducer(_view: DoorView, action: DoorAction): DoorView {
  switch (action.type) {
    case "reveal":
      return { kind: "invitation" };
    case "openStory":
      return { kind: "story-overlay" };
    case "closeStory":
      return { kind: "invitation" };
  }
}

/**
 * The entry view. Reduced motion never waits: the audit's flagged risk
 * for this exact mechanism is an empty-looking screen, so those visitors
 * land directly on the invitation.
 */
export function initialDoorView(reducedMotion: boolean): DoorView {
  return reducedMotion ? { kind: "invitation" } : { kind: "first-impression" };
}
