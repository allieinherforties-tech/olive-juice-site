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
import RitualFlame from "./RitualFlame";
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

const PUFFS = [
  { delay: 0, drift: "18px" },
  { delay: 400, drift: "-22px" },
  { delay: 900, drift: "10px" },
  { delay: 1500, drift: "-12px" },
  { delay: 2100, drift: "24px" },
];

/** Embers lift from the slip's burning edge, starting at the catch
 *  (74% of the burn) and riding up into the smoke column. Deterministic —
 *  no Math.random, so server and client agree and replays match. */
const EMBERS = [
  { delay: 3400, x: "-34px", drift: "-8px", rise: "-96px" },
  { delay: 3600, x: "10px", drift: "12px", rise: "-120px" },
  { delay: 3900, x: "-12px", drift: "-16px", rise: "-88px" },
  { delay: 4100, x: "26px", drift: "9px", rise: "-104px" },
  { delay: 4400, x: "-2px", drift: "18px", rise: "-130px" },
];

/** The strike's spark bloom: sixteen deterministic sparks radiating from
 *  the striker at the drag's end (the mood mock's gold-orange burst).
 *  Angles sweep a fan up and around the head; distances and delays come
 *  from index arithmetic — never Math.random — so server and client agree. */
const SPARKS = Array.from({ length: 16 }, (_, i) => ({
  angle: -175 + i * 11 + (i % 3) * 5, // a fan biased upward around the head
  dist: 42 + ((i * 17) % 52),
  delay: (i % 5) * 55,
  size: 3 + ((i * 7) % 4),
}));

/** The ignition poof (Allie, rework round 7: "more poof when the wish
 *  ignites"): a billow of hot flare puffs bursting from the catch point
 *  the instant the slip touches the flame — bigger and slower than the
 *  embers, so the moment reads as a soft explosion before the waft.
 *  Deterministic, like every particle here. */
const POOF = Array.from({ length: 10 }, (_, i) => ({
  angle: -168 + i * 37 + (i % 3) * 11, // a full ring, biased upward
  dist: 26 + ((i * 23) % 46),
  delay: (i % 4) * 70,
  size: 14 + ((i * 13) % 18),
}));

/** Where in the arc the slip touches the flame and catches. The CSS
 *  keyframes and this timeout must agree — it swaps in the char edge. */
const CATCH_AT = 0.74;

/** Where in the strike phase the head's drag across the striker ends and
 *  the phosphorus flares into the spark burst. Mirrored by the keyframes
 *  (the .matchStrike drag lands at 43%) and the .burst's delays. */
const STRIKE_AT = 0.43;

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

  const puffs = useMemo(
    () =>
      PUFFS.map((p, i) => (
        <span
          key={i}
          className={styles.puff}
          style={{
            animationDelay: `${p.delay}ms`,
            "--drift": p.drift,
          } as React.CSSProperties}
        />
      )),
    [],
  );

  const embers = useMemo(
    () =>
      EMBERS.map((e, i) => (
        <span
          key={i}
          className={styles.ember}
          style={{
            animationDelay: `${e.delay}ms`,
            "--ember-x": e.x,
            "--ember-drift": e.drift,
            "--ember-rise": e.rise,
          } as React.CSSProperties}
        />
      )),
    [],
  );

  const sparks = useMemo(
    () =>
      SPARKS.map((s, i) => (
        <span
          key={i}
          className={styles.spark}
          style={
            {
              animationDelay: `${Math.round(PHASE_MS.strike * STRIKE_AT) + s.delay}ms`,
              "--spark-angle": `${s.angle}deg`,
              "--spark-dist": `${s.dist}px`,
              "--spark-size": `${s.size}px`,
            } as React.CSSProperties
          }
        />
      )),
    [],
  );

  const poof = useMemo(
    () =>
      POOF.map((p, i) => (
        <span
          key={i}
          className={styles.poofPuff}
          style={
            {
              animationDelay: `${p.delay}ms`,
              "--poof-angle": `${p.angle}deg`,
              "--poof-dist": `${p.dist}px`,
              "--poof-size": `${p.size}px`,
            } as React.CSSProperties
          }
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
        } ${burningLit ? "" : styles.candleUnlit}`}
        aria-hidden="true"
      >
        {burningLit ? <RitualFlame flare /> : <span className={styles.wick} />}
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
        <div className={styles.smoke} aria-hidden="true">{puffs}</div>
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
        {/* The matchbox on the sill: the striker the opener drags across.
            Staging like the candle — present through the strike, pick and
            rise, gone with the flame's work done. */}
        {phase !== "smoke" && phase !== "star" ? (
          <div className={`${styles.matchbox} ${phase === "burning" ? styles.matchboxOut : ""}`} aria-hidden="true" />
        ) : null}
        {/* The spark burst: the hero. The bloom fires at the drag's end —
            gold-orange sparks fanning off the head against the dark sky —
            and the brief glow that remains when the sparks die is the
            flame settling on the head. */}
        {phase === "strike" ? (
          <div className={`${styles.burst} ${struck ? "" : styles.burstWait}`} aria-hidden="true">
            <span className={styles.burstGlow} />
            {sparks}
          </div>
        ) : null}
      {/* The ignition poof: the billow of hot flare that bursts from the
          catch point the instant the slip lights — the "more poof" beat,
          a soft explosion before the embers ride the waft. */}
      {phase === "burning" && caught ? (
        <div className={styles.poof} aria-hidden="true">{poof}</div>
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
