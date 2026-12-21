"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BURN_MOMENT,
  CATCH_UP_SEQUENCE,
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
  isPickPhase,
  PHASE_MS,
  REDUCED_MOTION,
  type BurnPhase,
} from "@/lib/burnMachine";
import styles from "./BurnOverlay.module.css";

interface BurnOverlayProps {
  onComplete: () => void;
  /** The star this burn adds to the sky: the last position of a
   *  burnedCount + 1 LCG run — the exact spot the scene keeps after
   *  onComplete, so the hand-off from overlay to scene is seamless. The
   *  video's rowdy star is the transition moment; this code star (the
   *  scene's star-in) is what persists. */
  nextStar?: { left: string; top: string } | null;
  /** Skip control per the blueprint ("friends who want to skip tap once");
   *  not a Copy Deck row — flagged in the PR. */
  skipLabel?: string | null;
  /** The participant's pick, lifted from the scene: the tap starts the
   *  whole gesture — the filmed moment plays for the wish they chose.
   *  One continuous gesture. */
  picked: boolean;
  /** Called when the machine reaches `pick`: the jar arms (the scene's
   *  labeled tap targets go live). The machine OPENS in `pick` — the jar
   *  is armed from arrival — so this fires on mount. */
  onPicking: () => void;
  /** Wishes this overlay session covers: 1 (default) is the nightly —
   *  one pick, one moment, done. k > 1 is the condensed catch-up
   *  sequence (Allie, Dec 20: "compress the time, never the meaning"):
   *  ONE continuous fire — one pick up front, then k compressed moments,
   *  each ending in a landing beat where the scene shows through and
   *  that wish's star settles in. Every wish still disintegrates and
   *  lands its own star. */
  sequenceCount?: number;
  /** Fires after each wish's moment completes — including the last —
   *  before onComplete. The caller applies one burn (one star) per call;
   *  onComplete then ends the session, never applies a burn. */
  onWishComplete?: () => void;
}

/**
 * The moment player's geometry on desktop: scale the clip so its
 * illustrated jar (BURN_MOMENT.sceneJar, measured off the poster) is
 * exactly as wide as the scene's live jar, and place it so the two jars'
 * bases coincide — the crossfade then hands one jar back to the other
 * with no size or position pop. Pure: unit-tested apart from the DOM.
 * Returns null (keep the full-frame takeover) when anything is missing.
 */
export function momentGeometry(
  frameW: number,
  frameH: number,
  jarRect: { left: number; width: number; bottom: number; height: number },
): React.CSSProperties | null {
  if (!frameW || !frameH || !jarRect.width || !jarRect.height) return null;
  const { left, width, bottom } = BURN_MOMENT.sceneJar;
  const scale = jarRect.width / width;
  return {
    left: jarRect.left + jarRect.width / 2 - (left + width / 2) * scale,
    top: jarRect.bottom - bottom * scale,
    width: frameW * scale,
    height: frameH * scale,
    right: "auto",
    bottom: "auto",
  };
}

/** The full-frame takeover is the phone composition (measured correct);
 *  the jar-matched frame applies from tablet widths up, where the
 *  full-frame scale drifts ~30% past the scene's jar. */
const DESKTOP_MOMENT_QUERY = "(min-width: 768px)";

/** Read the live jar and the playing clip, and derive the jar-matched
 *  player geometry — or null wherever a piece is missing (phone widths,
 *  no metadata yet, no live jar to match): the CSS full-frame takeover
 *  is the fallback and is never worse than today. */
function computeMomentStyle(
  player: HTMLVideoElement | null,
): React.CSSProperties | null {
  if (!player || !player.videoWidth || !player.videoHeight) return null;
  if (!window.matchMedia(DESKTOP_MOMENT_QUERY).matches) return null;
  const jar = document.querySelector("[data-burn-jar]");
  if (!(jar instanceof HTMLElement)) return null;
  const rect = jar.getBoundingClientRect();
  return momentGeometry(player.videoWidth, player.videoHeight, {
    left: rect.left,
    width: rect.width,
    bottom: rect.bottom,
    height: rect.height,
  });
}

/**
 * The nightly burn, folded into Allie's filmed cut (Dec 20): the
 * participant picks a wish first, then the full-screen player runs her
 * footage — strike, burn, smoke, the rowdy star — pick → moment →
 * settled. The baked star is the transition; the scene's code-drawn star
 * is what persists after the crossfade back to the illustrated baseline.
 * `settled` is terminal: the overlay unmounts after onComplete and there
 * is no replay path. Reduced motion never shows the player (pinned
 * display:none, test-enforced): the glow frame and the scene's crossfade
 * grammar carry the beat.
 */
export default function BurnOverlay({
  onComplete,
  nextStar = null,
  skipLabel = "Skip",
  picked,
  onPicking,
  sequenceCount = 1,
  onWishComplete,
}: BurnOverlayProps) {
  const [phase, setPhase] = useState<BurnPhase>(initialBurnPhase);
  /** True once the moment has fully played — the crossfade tail over the
   *  live scene: the rowdy star dissolves as the baseline shows through. */
  const [fading, setFading] = useState(false);
  /** Reduced motion only: the static glow has held its dwell and the
   *  tap-to-continue control is showing. The release is the tap — no
   *  clock ever advances the phase past the glow. */
  const [glowReady, setGlowReady] = useState(false);
  /** Wishes whose moment has finished (the caller landed each one's
   *  burn). Timers are scheduled with the wish index they belong to; a
   *  late timer for an already-completed wish is a no-op — a moment can
   *  never complete twice. */
  const doneRef = useRef(0);
  const completedRef = useRef(false);
  const skipRef = useRef<HTMLButtonElement>(null);
  /** Pending moment timers (fade, completion, stall bound) — cleared on
   *  skip and unmount so a finished ritual never sets state off-screen. */
  const momentTimersRef = useRef<number[]>([]);
  /** The playing clip's element, kept for geometry recomputation on
   *  resize (the jar-matched frame below). */
  const playerRef = useRef<HTMLVideoElement | null>(null);
  /** Desktop only: the jar-matched inline geometry for the player
   *  (momentGeometry above). Null — the CSS full-frame takeover — on
   *  phone widths, before metadata, or whenever the live jar can't be
   *  measured: the takeover is the graceful fallback everywhere. */
  const [momentStyle, setMomentStyle] = useState<React.CSSProperties | null>(
    null,
  );

  const clearMomentTimers = (): void => {
    for (const t of momentTimersRef.current) window.clearTimeout(t);
    momentTimersRef.current = [];
  };

  const scheduleMomentTimer = (fn: () => void, ms: number): void => {
    momentTimersRef.current.push(window.setTimeout(fn, ms));
  };

  // Reduced motion, read once per overlay mount (the OS-level preference
  // does not flip mid-ritual; the CSS media queries stay the live gate for
  // every visual). Under it the moment never runs on a clock: the glow
  // holds its dwell, Continue appears, and the participant's tap — not a
  // timer — releases to post-burn. The full-motion player path below is
  // untouched.
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The pick event, resolved in render (the lint-clean shape of an effect
  // here): the participant has tapped a wish during the waiting phase —
  // the moment plays for the wish they chose. Converges: `moment` leaves
  // this branch.
  if (phase === "pick" && picked) {
    setPhase("moment");
  }

  /**
   * One wish's moment has fully played. Land its burn (one star — the
   * persistence mechanic is per-wish, never batched), then either beat
   * to the next wish or settle the sequence. Idempotent per wish: the
   * timer carries the wish index it was scheduled for, so a late or
   * duplicate timer cannot re-apply a burn.
   */
  const completeWish = useCallback(
    (wishIndex: number): void => {
      if (doneRef.current !== wishIndex) return;
      clearMomentTimers();
      onWishComplete?.();
      doneRef.current = wishIndex + 1;
      setFading(false); // the tail finished; the next moment mounts fresh
      // The machine owns the transition: wishes still owed beat to the
      // landing beat; the last wish settles the sequence.
      setPhase(advanceBurnPhase("moment", sequenceCount - wishIndex - 1));
    },
    [onWishComplete, sequenceCount],
  );

  useEffect(() => {
    if (isBurnTerminal(phase)) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    // The pick is the machine's one event-driven phase: the clock holds
    // until the participant taps a wish.
    if (isPickPhase(phase)) return;
    // The landing beat: the scene shows through, the star the last moment
    // landed settles in (star-in runs 1.2s), then the fire takes the
    // screen back for the next wish. Always on the beat clock.
    if (phase === "beat") {
      const t = window.setTimeout(
        () => setPhase("moment"),
        CATCH_UP_SEQUENCE.beatMs,
      );
      return () => window.clearTimeout(t);
    }
    // Reduced motion: no bound advances the moment. A sequence's non-final
    // glow beats advance after the compressed dwell (still frames only —
    // no motion); the FINAL wish's glow arms Continue, and the release is
    // the tap (or Skip, below). The full-motion player path below is
    // untouched.
    if (reducedMotion) {
      if (phase === "moment" && !glowReady) {
        const wishIndex = doneRef.current;
        const remainingAfter = sequenceCount - wishIndex - 1;
        const t = window.setTimeout(
          () => {
            if (remainingAfter > 0) completeWish(wishIndex);
            else setGlowReady(true);
          },
          remainingAfter > 0
            ? REDUCED_MOTION.sequenceGlowHoldMs
            : REDUCED_MOTION.glowHoldMs,
        );
        return () => window.clearTimeout(t);
      }
      return;
    }
    // The bound, not the schedule: the player's real duration drives the
    // hand-off (onLoadedMetadata below). This timer only guarantees the
    // ritual walks forward if the metadata never arrives on a slow fetch —
    // the poster frame holds the screen until it does.
    const wishIndex = doneRef.current;
    const bound = PHASE_MS.moment + BURN_MOMENT.stallHeadroomMs;
    const t = window.setTimeout(() => completeWish(wishIndex), bound);
    return () => window.clearTimeout(t);
  }, [phase, onComplete, glowReady, reducedMotion, sequenceCount, completeWish]);
  // The moment's real clock, read from the clip itself (no hardcoded
  // durations, no frame assumptions — a replacement clip re-times the
  // whole gesture from its own metadata): the fade starts as the clip
  // ends, the machine completes the wish one fade tail later. A sequence
  // moment plays at the catch-up rate — the wall-clock beat divides by it.
  const onLoadedMetadata = (event: React.SyntheticEvent<HTMLVideoElement>): void => {
    const player = event.currentTarget;
    playerRef.current = player;
    setMomentStyle(computeMomentStyle(player));
    const rate = sequenceCount > 1 ? CATCH_UP_SEQUENCE.playbackRate : 1;
    if (rate !== 1) player.playbackRate = rate;
    const duration = player.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const ms = Math.round((duration * 1000) / rate);
    const wishIndex = doneRef.current;
    scheduleMomentTimer(() => setFading(true), ms);
    scheduleMomentTimer(() => completeWish(wishIndex), ms + BURN_MOMENT.fadeTailMs);
  };

  // The full-screen sheet covers the trigger behind it; pull keyboard focus
  // onto the skip control so focus is never lost behind the overlay. On the
  // way out, no pending moment timer outlives the overlay.
  useEffect(() => {
    skipRef.current?.focus();
    return clearMomentTimers;
  }, []);

  // Reaching `pick` arms the scene: the jar's tap targets go live. The
  // machine OPENS in `pick` — the jar is armed from arrival.
  useEffect(() => {
    if (phase === "pick") onPicking();
  }, [phase, onPicking]);

  // The scene stands down while the moment plays: the body attribute
  // (read by the global stylesheet) hides the illustrated scene — the
  // jar, its slips, every piece of chrome that could share the screen
  // with the film — and hands the frame to the player alone. It comes
  // OFF the instant the crossfade tail starts (`fading`), so the film
  // dissolves over the live scene exactly as before: the star lands,
  // the pile decrements, the scene shows through. Delayed-hide CSS
  // (globals.css, 600ms = the player's fade-in) keeps the poster seam
  // invisible; reduced motion never sets it — the glow frame needs the
  // scene on screen.
  useEffect(() => {
    if (reducedMotion || phase !== "moment" || fading) return;
    document.body.dataset.burnMoment = "true";
    return () => {
      delete document.body.dataset.burnMoment;
    };
  }, [phase, fading, reducedMotion]);

  // Keep the jar-matched frame on the live jar: recompute when the
  // viewport changes mid-moment. No-op on phone (geometry stays null —
  // the full-frame takeover owns those widths untouched).
  useEffect(() => {
    if (phase !== "moment") return;
    const update = (): void =>
      setMomentStyle(computeMomentStyle(playerRef.current));
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [phase]);

  // The reduced-motion release: Continue (or Skip) is the only way out of
  // the final glow — the machine never advances it on a clock. The tap
  // lands the final wish's burn and settles the whole sequence.
  const releaseGlow = (): void => {
    clearMomentTimers();
    if (doneRef.current < sequenceCount && phase === "moment") {
      doneRef.current += 1;
      onWishComplete?.();
    }
    completedRef.current = true;
    onComplete();
    setPhase("settled");
  };

  /** Announced text per phase — the animation itself is decorative. The
   *  pick keeps the folded line, the moment keeps the burning line, the
   *  beat announces the next wish rising, the settled keeps the star
   *  line: the announcement surface is unchanged. */
  const phaseText = {
    pick: "The wish is folded in the flame’s path.",
    moment: "The wish is burning.",
    beat: "Another wish rises to the flame.",
    settled: "The wish has become a star.",
  }[phase];

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      data-phase={phase}
      data-burn-stage=""
      style={
        {
          "--star-x": nextStar?.left,
          "--star-y": nextStar?.top,
        } as React.CSSProperties
      }
    >
      <p className={styles.srOnly}>{phaseText}</p>
      {/* The moment: Allie's cut, full-frame. The player covers the live
          scene exactly — its poster is the first frame of the same scene
          region, so mounting never flashes. On `fading` it dissolves: the
          baked rowdy star hands off to the scene's code star as the
          baseline shows through. WebKit-safe: muted, playsInline, H.264
          yuv420p MP4, no alpha. Reduced motion pins it display:none in
          CSS (test-enforced) — the glow frame carries the beat. */}
      {phase === "moment" ? (
        <video
          className={`${styles.moment} ${fading ? styles.momentFading : ""}`}
          style={momentStyle ?? undefined}
          src={BURN_MOMENT.src}
          poster={BURN_MOMENT.poster}
          autoPlay
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={onLoadedMetadata}
          onError={() => setFading(true)}
          aria-hidden="true"
        />
      ) : null}
      {/* Reduced motion: the glow frame — the dignified crossfade grammar
          the burn always fell back to. One golden breath over the scene;
          the scene's star-in lands after. Pure CSS gating: shown only
          under prefers-reduced-motion (hidden for everyone else), so no
          JS reads the media query and hydration never drifts. */}
      {phase === "moment" ? (
        <span className={styles.glowFrame} aria-hidden="true" />
      ) : null}
      {/* Reduced motion, after the glow's dwell: the tap-to-continue
          control. The spec's beat — the participant releases the moment
          themselves; the ritual is never taken away on a timer. */}
      {phase === "moment" && reducedMotion && glowReady ? (
        <button
          type="button"
          className={`btn-quiet ${styles.continue}`}
          onClick={releaseGlow}
        >
          Continue
        </button>
      ) : null}
      {skipLabel && !isBurnTerminal(phase) ? (
        <button
          ref={skipRef}
          type="button"
          className={`btn-quiet ${styles.skip}`}
          onClick={() => {
            clearMomentTimers();
            // Skipping fast-forwards the fire; it never cancels it. Every
            // wish the session still owes lands its burn and its star —
            // the condensed catch-up completes, just unwitnessed.
            while (doneRef.current < sequenceCount) {
              doneRef.current += 1;
              onWishComplete?.();
            }
            completedRef.current = true;
            onComplete();
            // Terminal by the product rule: no replay.
            setPhase("settled");
          }}
        >
          {skipLabel}
        </button>
      ) : null}
    </div>
  );
}
