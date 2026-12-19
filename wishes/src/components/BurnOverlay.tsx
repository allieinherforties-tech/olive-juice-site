"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
  isPickPhase,
  PHASE_MS,
  type BurnPhase,
} from "@/lib/burnMachine";
import styles from "./BurnOverlay.module.css";

interface BurnOverlayProps {
  onComplete: () => void;
  /** The star this burn adds to the sky: the last position of a
   *  burnedCount + 1 LCG run — the exact spot the scene keeps after
   *  onComplete, so the hand-off from overlay to scene is seamless. */
  nextStar?: { left: string; top: string } | null;
  /** Skip control per the blueprint ("friends who want to skip tap once");
   *  not a Copy Deck row — flagged in the PR. */
  skipLabel?: string | null;
  /** The participant's pick, lifted from the scene: the tap starts the
   *  whole gesture — the match strikes for the wish they chose, then the
   *  slip rises to it and the burn begins. One continuous gesture. */
  picked: boolean;
  /** Called when the machine reaches `pick`: the jar arms (the scene's
   *  labeled tap targets go live). The machine OPENS in `pick` — the jar
   *  is armed from arrival — so this fires on mount. */
  onPicking: () => void;
}

/** Embers lift from the slip's burning edge, starting at the catch
 *  (74% of the burn) and riding up into the smoke column. Deterministic —
 *  no Math.random, so server and client agree and replays match.
 *  Two dozen: the reel's embers are a crowd of point sources, not a
 *  handful — each its own size, delay, drift and burn-out height. */
const EMBERS = [
  { delay: 3300, x: "-30px", drift: "-10px", rise: "-120px", size: 5, dur: 2600 },
  { delay: 3380, x: "14px", drift: "18px", rise: "-150px", size: 4, dur: 2900 },
  { delay: 3480, x: "-8px", drift: "-20px", rise: "-96px", size: 6, dur: 2400 },
  { delay: 3560, x: "30px", drift: "12px", rise: "-132px", size: 3, dur: 3000 },
  { delay: 3650, x: "2px", drift: "24px", rise: "-170px", size: 5, dur: 2700 },
  { delay: 3740, x: "-22px", drift: "-14px", rise: "-108px", size: 4, dur: 3100 },
  { delay: 3830, x: "20px", drift: "-26px", rise: "-140px", size: 3, dur: 2600 },
  { delay: 3930, x: "-38px", drift: "-6px", rise: "-115px", size: 5, dur: 2900 },
  { delay: 4020, x: "44px", drift: "20px", rise: "-160px", size: 3, dur: 2800 },
  { delay: 4110, x: "-14px", drift: "30px", rise: "-180px", size: 4, dur: 3000 },
  { delay: 4200, x: "8px", drift: "-34px", rise: "-128px", size: 6, dur: 2500 },
  { delay: 4290, x: "-26px", drift: "8px", rise: "-145px", size: 3, dur: 3200 },
  { delay: 4380, x: "36px", drift: "-16px", rise: "-101px", size: 5, dur: 2700 },
  { delay: 4470, x: "-4px", drift: "-28px", rise: "-165px", size: 4, dur: 3000 },
  { delay: 4560, x: "24px", drift: "34px", rise: "-138px", size: 3, dur: 2800 },
  { delay: 4650, x: "-42px", drift: "-18px", rise: "-122px", size: 5, dur: 3100 },
  { delay: 4740, x: "12px", drift: "6px", rise: "-190px", size: 3, dur: 2900 },
  { delay: 4830, x: "-18px", drift: "22px", rise: "-112px", size: 6, dur: 2600 },
  { delay: 4920, x: "40px", drift: "-30px", rise: "-155px", size: 4, dur: 3000 },
  { delay: 5010, x: "-34px", drift: "14px", rise: "-176px", size: 3, dur: 2800 },
  { delay: 5100, x: "18px", drift: "-40px", rise: "-134px", size: 5, dur: 2700 },
  { delay: 5190, x: "0px", drift: "26px", rise: "-148px", size: 4, dur: 3200 },
  { delay: 5280, x: "-10px", drift: "-36px", rise: "-106px", size: 5, dur: 2900 },
  { delay: 5370, x: "28px", drift: "16px", rise: "-158px", size: 3, dur: 3000 },
];

/** Where in the arc the slip touches the flame and catches. The CSS
 *  keyframes and this timeout must agree — it swaps in the char edge. */
const CATCH_AT = 0.74;

/** Where in the strike phase the head's drag across the striker ends and
 *  the phosphorus flares into the spark burst. Mirrored by the keyframes
 *  (the .matchStrike drag lands at 43%) and the flare footage's mount. */
const STRIKE_AT = 0.43;

/** The sourced, palette-graded fire footage (the Dec 19 rebuild): real
 *  flame and smoke, cut from license-clean footage (Pexels License — see
 *  public/burn/CREDITS.md), keyed and graded offline to the night palette.
 *  Real tongues, real billow, real turbulence — the fBm renders read fake;
 *  this is what the reel's fire actually is. Muted, decorative, not
 *  repeated; hidden under reduced motion (the crossfade grammar carries
 *  the beat). */
function Footage({
  src,
  className,
}: {
  src: "/burn/flare.webm" | "/burn/wick.webm" | "/burn/poof.webm" | "/burn/plume.webm";
  className: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    // Autoplay is the intent and muted playback is always allowed; a
    // rejected play() just leaves the frame unstarted — nothing to
    // surface, and no fallback exists for it either.
    ref.current?.play?.()?.catch(() => {});
  }, []);
  return (
    <video
      ref={ref}
      className={`${styles.footage} ${className}`}
      src={src}
      autoPlay
      muted
      playsInline
      aria-hidden="true"
    />
  );
}

/**
 * The nightly burn, in Allie's corrected order (Dec 19, rework round):
 * pick → strike → folded → burning → smoke → star. The participant picks
 * a wish first — the match waits unlit beside the matchbox — then the
 * strike plays for that wish, fluid and elegant, and the lit match
 * carries into the burn. The star is terminal — the overlay unmounts
 * after onComplete and there is no replay path.
 */
export default function BurnOverlay({
  onComplete,
  nextStar = null,
  skipLabel = "Skip",
  picked,
  onPicking,
}: BurnOverlayProps) {
  const [phase, setPhase] = useState<BurnPhase>(initialBurnPhase);
  /** The head has dragged across the striker: the phosphorus flares into
   *  the spark burst, then the flame settles on the head. */
  const [struck, setStruck] = useState(false);
  /** The slip has touched the flame: char edge, ignition flash, flare,
   *  embers — the magical incineration begins here. */
  const [caught, setCaught] = useState(false);
  const completedRef = useRef(false);
  const skipRef = useRef<HTMLButtonElement>(null);

  // The pick event, resolved in render (the lint-clean shape of an effect
  // here): the participant has tapped a wish during the waiting phase —
  // the strike plays for the wish they chose. Converges: `strike` leaves
  // this branch.
  if (phase === "pick" && picked) {
    setPhase("strike");
  }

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
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 800 : PHASE_MS[phase as Exclude<BurnPhase, "pick">];
    const t = setTimeout(() => setPhase(advanceBurnPhase(phase)), ms);
    return () => clearTimeout(t);
  }, [phase, onComplete]);

  // The full-screen sheet covers the trigger behind it; pull keyboard focus
  // onto the skip control so focus is never lost behind the overlay.
  useEffect(() => {
    skipRef.current?.focus();
  }, []);

  // The strike beat: the match drifts to the box, then its head drags
  // across the striker — at STRIKE_AT the drag ends and the head flares
  // into the spark burst. The scene's candle stays dark through here (the
  // lit candle is what read confusing); the only fire is born from the
  // spark, and it lights the slip later.
  useEffect(() => {
    if (phase !== "strike") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 800 : PHASE_MS.strike;
    const t = setTimeout(() => setStruck(true), Math.round(duration * STRIKE_AT));
    return () => clearTimeout(t);
  }, [phase]);
  // The catch beat inside the burning phase: when the slip's arc reaches
  // the flame (CATCH_AT, mirrored by the keyframes), the incineration
  // starts — ignition flash, char edge, flare, embers. Only ever set true:
  // rendering gates on the phase, and a fresh burn remounts fresh.
  useEffect(() => {
    if (phase !== "burning") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 800 : PHASE_MS.burning;
    const t = setTimeout(() => setCaught(true), Math.round(duration * CATCH_AT));
    return () => clearTimeout(t);
  }, [phase]);

  // Reaching `pick` arms the scene: the jar's tap targets go live. The
  // machine OPENS in `pick` — the jar is armed from arrival.
  useEffect(() => {
    if (phase === "pick") onPicking();
  }, [phase, onPicking]);

  const embers = useMemo(
    () =>
      EMBERS.map((e, i) => (
        <span
          key={i}
          className={styles.ember}
          style={{
            animationDelay: `${e.delay}ms`,
            animationDuration: `${e.dur}ms`,
            width: e.size,
            height: e.size,
            "--ember-x": e.x,
            "--ember-drift": e.drift,
            "--ember-rise": e.rise,
          } as React.CSSProperties}
        />
      )),
    [],
  );

  /** Announced text per phase — the animation itself is decorative. The
   *  strike keeps the match line, the pick keeps the folded line: no new
   *  announcements beyond the flow this reorder replaces. */
  const phaseText = {
    pick: "The wish is folded in the flame’s path.",
    strike: "A match strikes.",
    folded: "The wish is folded in the flame’s path.",
    burning: "The wish is burning.",
    smoke: "The wish has burned; the smoke is rising.",
    star: "The wish has become a star.",
  }[phase];

  const burningLit = phase === "burning" && caught;

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      data-phase={phase}
      style={{ "--candle-x": "calc(-1 * min(38vw, 204px))", "--star-x": nextStar?.left, "--star-y": nextStar?.top } as React.CSSProperties}
    >
      <p className={styles.srOnly}>{phaseText}</p>
      {/* The candle is burn staging: it mounts with the overlay and gutters
          out once its work is done — the scene gains no permanent element.
          It stands UNLIT until the slip catches: no steady flame before the
          strike, no fire the participant did not earn (the confusing
          already-burning look). The living flame appears at the catch. */}
      <div
        className={`${styles.candle} ${
          phase === "smoke" || phase === "star" ? styles.candleOut : ""
        } ${burningLit ? styles.candleLit : styles.candleUnlit}`}
        aria-hidden="true"
      >
        {burningLit ? (
          <span className={styles.footageWick}>
            <Footage src="/burn/wick.webm" className={styles.footageWickClip} />
            <span className={styles.flameBase} />
          </span>
        ) : (
          <span className={styles.wick} />
        )}
      </div>
      {phase === "folded" ? (
        <div className={`${styles.slip} ${styles.waiting}`}>
          <span className={styles.handwriting} aria-hidden="true" />
        </div>
      ) : phase === "burning" ? (
        <div className={`${styles.slip} ${styles.burning} ${caught ? styles.ignited : ""}`}>
          <span className={styles.handwriting} aria-hidden="true" />
        </div>
      ) : phase === "smoke" ? (
        <>
          {/* The plume: real turbulent smoke — a column that rises, curls,
              and thins to nothing, drafted by its own heat (the reel's
              smoke has volume and direction). Reduced motion hides every
              .footage in CSS — the crossfade grammar carries the beat. */}
          <Footage src="/burn/plume.webm" className={styles.footageSmoke} />
          <span className={styles.carrier} aria-hidden="true" />
        </>
      ) : phase === "star" ? (
        <span
          className={styles.star}
          role="img"
          aria-label="A star joins the sky"
        >
          ✦
        </span>
      ) : null}
        {/* The match: one match for the whole gesture. It waits unlit
            beside the box while the participant picks (pick), then — for
            the wish they chose — drifts in, strikes itself across the
            box's striker, and lifts lit (strike), sweeps to the candle as
            the slip rises (folded), then rides out with the smoke
            (burning) — the hand that lit the fire, seen leaving. */}
        {phase !== "smoke" && phase !== "star" ? (
          <div
            className={`${styles.match} ${struck ? styles.matchStruck : ""} ${
              phase === "pick"
                ? styles.matchWaiting
                : phase === "strike"
                  ? styles.matchStrike
                  : phase === "folded"
                    ? styles.matchToWick
                    : styles.matchRide
            }`}
            aria-hidden="true"
          >
            <span className={styles.matchHead} />
          </div>
        ) : null}
        {/* The matchbox on the sill: the striker the opener drags across,
            modeled on Allie's real brass box (her photos, Dec 19): matte
            brushed-brass casing, red-brown striker inset into the top
            face behind a brass window-frame, and the cobalt drawer open
            a breath — teal zigzag inner face, cream matches with sage
            tips resting in the opening. Staging like the candle —
            present through the pick, strike and rise, gone with the
            flame's work done. */}
        {phase !== "smoke" && phase !== "star" ? (
          <div className={`${styles.matchbox} ${phase === "burning" ? styles.matchboxOut : ""}`} aria-hidden="true">
            <span className={styles.matchboxInner} />
            <span className={styles.drawerMatch} />
            <span className={`${styles.drawerMatch} ${styles.drawerMatch2}`} />
          </div>
        ) : null}
        {/* The spark burst: the hero. The bloom fires at the drag's end —
            real fluid sparks fanning off the head against the dark sky —
            and the brief glow that remains when the sparks die is the
            flame settling on the head. */}
        {phase === "strike" ? (
          <div className={`${styles.burst} ${struck ? "" : styles.burstWait}`} aria-hidden="true">
            <span className={styles.burstGlow} />
            {struck ? <Footage src="/burn/flare.webm" className={styles.footageFlare} /> : null}
          </div>
        ) : null}
      {/* The ignition poof: the billow of hot smoke that bursts from the
          catch point the instant the slip lights — real volumetric smoke,
          blooming big and soft, then thinning into the plume (it stays
          mounted into the smoke phase, overlapping the rising column, so
          catch → plume reads as one continuous breath). */}
      {(phase === "burning" || phase === "smoke") && caught ? (
        <Footage src="/burn/poof.webm" className={styles.footagePoof} />
      ) : null}
      {/* The carrier: the wish's last light, leaving the smoke column's
          top for the star's exact spot (the scene keeps it after
          onComplete). It launches as the column climbs and lands just
          before the phase flips — the bloom takes the light over — so the
          plume reads as one continuous waft: flame → column → carrier →
          star. */}
      {phase === "smoke" ? (
        <span className={styles.carrier} aria-hidden="true" />
      ) : null}
      {/* Embers lift from the burning edge and ride up into the smoke —
          they belong to the burn stage, not the slip, so they survive the
          slip's unmount and carry the eye upward into the star field. */}
      {phase === "burning" || phase === "smoke" ? (
        <div className={styles.embers} aria-hidden="true">{embers}</div>
      ) : null}
      {skipLabel && !isBurnTerminal(phase) ? (
        <button
          ref={skipRef}
          type="button"
          className={`btn-quiet ${styles.skip}`}
          onClick={() => {
            completedRef.current = true;
            onComplete();
          }}
        >
          {skipLabel}
        </button>
      ) : null}
    </div>
  );
}
