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

export type BurnPhase = "pick" | "moment" | "beat" | "settled";

/**
 * The condensed catch-up sequence (Allie, Dec 20 decision 5: "compress the
 * time, never the meaning"). When k > 1 nights were missed, ONE overlay
 * session covers all k wishes: one pick up front, then k moments — each
 * the same filmed cut, played faster — separated by a landing beat where
 * the live scene shows through and that wish's star settles in.
 */
export const CATCH_UP_SEQUENCE = {
  /** Each sequence moment plays the clip at this rate (10s → 5s): the
   *  per-wish beat compresses, the gesture itself is untouched. */
  playbackRate: 2,
  /** The inter-wish beat: the scene shows, the new star lands. The
   *  scene's star-in runs 1.2s — the beat gives it room to settle
   *  before the fire takes the screen again. */
  beatMs: 1_600,
} as const;

/** Phase durations in ms. `pick` has none: it ends when the participant
 *  taps a wish, never on the clock. `moment` follows the clip: the player
 *  drives its real duration (video.duration), this constant is the sanity
 *  bound only — the state never hangs if the metadata is late by a beat.
 *  `beat` has none here either: its clock is CATCH_UP_SEQUENCE.beatMs.
 *  `settled` is terminal with no clock: reaching it fires onComplete and
 *  the overlay unmounts into the scene (the scene's own star-in carries
 *  the settling). */
export const PHASE_MS: Record<"moment", number> = {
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
  /** Condensed catch-up sequence: the per-wish glow dwell. Still frames
   *  only — no motion — and the dwell compresses to keep a long catch-up
   *  from becoming a wait. The sequence's ONE Continue arms after the
   *  final wish's dwell; Skip stays available throughout. */
  sequenceGlowHoldMs: 1_200,
} as const;

export function initialBurnPhase(): BurnPhase {
  return "pick";
}

/**
 * Advance one phase. `settled` is terminal: advancing past it returns
 * `settled`. From `pick` this is the pick event's transition — callers
 * drive it with the participant's tap, not a timer.
 *
 * `remainingAfter` is how many wishes the session still owes AFTER the
 * current one (0 for the nightly). A moment with wishes still owed beats
 * to the landing beat instead of settling — that is the condensed
 * catch-up: one continuous sequence, k moments, k landed stars.
 */
export function advanceBurnPhase(phase: BurnPhase, remainingAfter = 0): BurnPhase {
  switch (phase) {
    case "pick":
      return "moment";
    case "moment":
      return remainingAfter > 0 ? "beat" : "settled";
    case "beat":
      return "moment"; // the next wish's moment — same continuous session
    case "settled":
      return "settled"; // terminal — no replay
  }
}

/** The machine's waiting phases: `pick` waits for the participant (the
 *  clock holds until the tap); `beat` is the sequence's own pause — it
 *  always advances on the beat clock. */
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
 *  audio stripped, encoded web-H.264, faststart. The Dec 21 render arrives
 *  chrome-free (a generated frame, not a screen capture), so the scene
 *  region is the full 720x1280 frame — cropTop is 0 and the player shows
 *  the entire clip. Swapping in another replacement clip is a file drop
 *  plus, if its scene region differs, these two numbers. */
export const BURN_MOMENT = {
  /** Public path under wishes/public/burn/. */
  src: "/burn/moment.mp4",
  /** First frame of the cropped scene region — matches the live resting
   *  scene, so mounting the player never flashes. */
  poster: "/burn/moment-poster.jpg",
  /** The scene region of the source capture, px at its native width.
   *  The player shows exactly this region; the encode cropped to it.
   *  0/720 = full frame: the current clip has no chrome to remove. */
  cropTop: 0,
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
  /** The clip's illustrated jar, measured off the poster frame (px at the
   *  native 720×1280): the glass body's left edge and width, and the base
   *  line where it stands on the sill. On desktop the player scales and
   *  places the frame so THIS jar exactly matches the scene's live jar —
   *  same width, same base — so the crossfade hands one jar back to the
   *  other with no size or position pop. (At phone widths the full-frame
   *  takeover already lands the clip at the scene's scale — measured:
   *  330 × 390/720 ≈ 179px against the jar's 184 — so the takeover keeps
   *  the frame untouched there.) A replacement clip with different
   *  framing re-measures these three numbers, like cropTop above. */
  sceneJar: { left: 205, width: 330, bottom: 948 },
} as const;
