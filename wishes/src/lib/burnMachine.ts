/**
 * The burn state machine: pick → moment → settled.
 *
 * Allie's Dec 20 direction folds the old five-phase CSS arc (strike →
 * folded → burning → smoke → star) into her filmed cut: the video IS the
 * strike, the burn, the smoke and the rowdy star — one 10s gesture, no
 * re-animation, no new versions. `pick` waits for the participant (no
 * timer); the `moment` runs for the length of the clip; `settled` is
 * terminal — there is no replay path, by product rule: a burned wish is
 * never shown again, so the animation can never run backward or repeat.
 */

export type BurnPhase = "pick" | "moment" | "settled";

/** Phase durations in ms. `pick` has none: it ends when the participant
 *  taps a wish, never on the clock. `moment` follows the clip: the player
 *  drives its real duration (video.duration), this constant is the sanity
 *  bound only — the state never hangs if the metadata is late by a beat.
 *  `settled` is terminal with no clock: reaching it fires onComplete and
 *  the overlay unmounts into the scene (the scene's own star-in carries
 *  the settling). */
export const PHASE_MS: Record<Exclude<BurnPhase, "pick" | "settled">, number> = {
  moment: 10_000,
};

/** Reduced-motion beat (punch-list item 6): the moment never runs on a
 *  clock — the static glow holds for this dwell, then the tap-to-continue
 *  control appears. The release to post-burn is the participant's tap,
 *  never a timer (Skip remains available throughout). */
export const REDUCED_MOTION = {
  /** The static glow's hold before Continue appears — inside the spec's
   *  3–4 second window. */
  glowHoldMs: 3_500,
} as const;

export function initialBurnPhase(): BurnPhase {
  return "pick";
}

/** Advance one phase. `settled` is terminal: advancing past it returns
 *  `settled`. From `pick` this is the pick event's transition — callers
 *  drive it with the participant's tap, not a timer. */
export function advanceBurnPhase(phase: BurnPhase): BurnPhase {
  switch (phase) {
    case "pick":
      return "moment";
    case "moment":
      return "settled";
    case "settled":
      return "settled"; // terminal — no replay
  }
}

/** The machine's one waiting phase: the jar is armed from arrival and the
 *  clock holds until the participant picks. */
export function isPickPhase(phase: BurnPhase): boolean {
  return phase === "pick";
}

export function isBurnTerminal(phase: BurnPhase): boolean {
  return phase === "settled";
}

/** Total ms from pick to settled (the pick adds none, the moment follows
 *  the clip's real duration in the player): the moment's sanity bound plus
 *  the crossfade tail. Sanity bounds only. */
export function totalBurnMs(): number {
  return PHASE_MS.moment + BURN_MOMENT.fadeTailMs;
}

/** The burn moment, the clip as Allie cut it. Delivery processing only —
 *  the Safari bar region is cropped off the top (never re-graded), audio
 *  stripped, encoded web-H.264, faststart. Swapping in a replacement clip
 *  (the commissioned no-strikeplate recut) is a file drop plus, if its
 *  scene region differs, these two numbers. */
export const BURN_MOMENT = {
  /** Public path under wishes/public/burn/. */
  src: "/burn/moment.mp4",
  /** First frame of the cropped scene region — matches the live resting
   *  scene, so mounting the player never flashes. */
  poster: "/burn/moment-poster.jpg",
  /** The scene region of the source capture, px at its native width.
   *  The player shows exactly this region; the encode cropped to it. */
  cropTop: 130,
  /** Native width of the encoded clip. */
  cropWidth: 720,
  /** The crossfade tail: the player dissolves over the live scene before
   *  the machine settles — the rowdy star dissolving as the code star
   *  prepares to land. Reduced motion skips it (no video, no tail). */
  fadeTailMs: 750,
  /** Bound headroom past the clip's nominal length: if the fetch stalls
   *  mid-play, the machine still walks forward (the poster frame holds
   *  the screen) instead of hanging the ritual. */
  stallHeadroomMs: 4_000,
  /** Sanity bound for the phase clock; the player's real duration drives
   *  the hand-off when metadata arrives. */
  fallbackMs: PHASE_MS.moment,
} as const;
