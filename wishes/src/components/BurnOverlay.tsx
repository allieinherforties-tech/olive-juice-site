"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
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

/** Where in the arc the slip touches the flame and catches. The CSS
 *  keyframes and this timeout must agree — it swaps in the char edge. */
const CATCH_AT = 0.74;

/** Where in the match phase the flaring head touches the wick and the
 *  candle's flame catches. Mirrored by the keyframes, like CATCH_AT. */
const STRIKE_AT = 0.6;

/**
 * The nightly burn: folded → match → burning → smoke → star. The star is
 * terminal — the overlay unmounts after onComplete and there is no replay path.
 */
export default function BurnOverlay({
  onComplete,
  nextStar = null,
  skipLabel = "Skip",
}: BurnOverlayProps) {
  const [phase, setPhase] = useState<BurnPhase>(initialBurnPhase);
  /** The match has struck: the wick lights, the shared flame catches —
   *  the one-flame rule's ignition moment. */
  const [struck, setStruck] = useState(false);
  /** The slip has touched the flame: char edge, ignition flash, flare,
   *  embers — the magical incineration begins here. */
  const [caught, setCaught] = useState(false);
  const completedRef = useRef(false);
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isBurnTerminal(phase)) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduced ? 800 : PHASE_MS[phase as Exclude<BurnPhase, "folded">];
    const t = setTimeout(() => setPhase(advanceBurnPhase(phase)), ms);
    return () => clearTimeout(t);
  }, [phase, onComplete]);

  // The full-screen sheet covers the trigger behind it; pull keyboard focus
  // onto the skip control so focus is never lost behind the overlay.
  useEffect(() => {
    skipRef.current?.focus();
  }, []);

  // The strike beat inside the match phase: the match slides in, then
  // its head flares across the wick — the candle's ignition moment. The
  // scene's dormant flame re-kindles exactly here (RitualApp gates
  // candleDormant on burning, not match), so the strike is the one fire
  // catching, never two.
  useEffect(() => {
    if (phase !== "match") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 800 : PHASE_MS.match;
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

  /** Announced text per phase — the animation itself is decorative. */
  const phaseText = {
    folded: "The wish is folded in the flame’s path.",
    match: "A match strikes.",
    burning: "The wish is burning.",
    smoke: "The wish has burned; the smoke is rising.",
    star: "The wish has become a star.",
  }[phase];

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      data-phase={phase}
      style={{ "--candle-x": "calc(-1 * min(44vw, 204px))", "--star-x": nextStar?.left, "--star-y": nextStar?.top } as React.CSSProperties}
    >
      <p className={styles.srOnly}>{phaseText}</p>
      {/* The candle is burn staging: it mounts with the overlay and gutters
          out once its work is done — the scene gains no permanent element.
          The living flame flares when the slip catches. */}
      <div
        className={`${styles.candle} ${
          phase === "smoke" || phase === "star" ? styles.candleOut : ""
        }`}
        aria-hidden="true"
      >
        <RitualFlame flare={(phase === "match" && struck) || (phase === "burning" && caught)} />
      </div>
      {phase === "folded" || phase === "match" ? (
        <div className={`${styles.slip} ${styles.waiting}`}>
          <span className={styles.handwriting} aria-hidden="true" />
        </div>
      ) : phase === "burning" ? (
        <div className={`${styles.slip} ${styles.burning} ${caught ? styles.ignited : ""}`}>
          <span className={styles.handwriting} aria-hidden="true" />
        </div>
      ) : phase === "smoke" ? (
        <div className={styles.smoke} aria-hidden="true">{puffs}</div>
      ) : (
        <span
          className={styles.star}
          role="img"
          aria-label="A star joins the sky"
        >
          ✦
        </span>
      )}
        {/* The match: slides in during `match`, strikes at STRIKE_AT (head
            flares), then rides out with the slip's rise. Its spent stub stays
            through `burning` — the hand that lit the fire, seen leaving. */}
        {phase === "match" || phase === "burning" ? (
          <div
            className={`${styles.match} ${
              phase === "burning" || (phase === "match" && struck) ? styles.matchStruck : ""
            }`}
            aria-hidden="true"
          >
            <span className={styles.matchHead} />
          </div>
        ) : null}
      {/* The carrier: the wish's last light, leaving the smoke column's
          top for the star's exact spot (the scene keeps it after
          onComplete). It crosses the smoke→star phase boundary — light
          launched while the column climbs, landing as the star is born —
          so the plume reads as one continuous waft. */}
      {phase === "burning" || phase === "smoke" || (phase === "match" && struck) ? (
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
