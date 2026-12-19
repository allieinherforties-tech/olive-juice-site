"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  advanceBurnPhase,
  initialBurnPhase,
  isBurnTerminal,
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
}

const PUFFS = [
  { delay: 0, drift: "18px" },
  { delay: 400, drift: "-22px" },
  { delay: 900, drift: "10px" },
  { delay: 1500, drift: "-12px" },
  { delay: 2100, drift: "24px" },
];

/**
 * The nightly burn: folded → burning → smoke → star. The star is terminal —
 * the overlay unmounts after onComplete and there is no replay path.
 */
export default function BurnOverlay({
  onComplete,
  nextStar = null,
  skipLabel = "Skip",
}: BurnOverlayProps) {
  const [phase, setPhase] = useState<BurnPhase>(initialBurnPhase);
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

  /** Announced text per phase — the animation itself is decorative. */
  const phaseText = {
    folded: "The wish is folded in the flame’s path.",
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
      style={{ "--candle-x": "calc(-1 * (min(23vw, 160px) + 44px))" } as React.CSSProperties}
    >
      <p className={styles.srOnly}>{phaseText}</p>
      {/* The candle is burn staging: it mounts with the overlay and gutters
          out once its work is done — the scene gains no permanent element. */}
      <div
        className={`${styles.candle} ${
          phase === "smoke" || phase === "star" ? styles.candleOut : ""
        }`}
        aria-hidden="true"
      />
      {phase === "folded" || phase === "burning" ? (
        <div className={`${styles.slip} ${phase === "burning" ? styles.burning : ""}`}>
          <span className={styles.handwriting} aria-hidden="true" />
        </div>
      ) : phase === "smoke" ? (
        <div className={styles.smoke} aria-hidden="true">{puffs}</div>
      ) : (
        <span
          className={styles.star}
          role="img"
          aria-label="A star joins the sky"
          style={{ "--star-x": nextStar?.left, "--star-y": nextStar?.top } as React.CSSProperties}
        >
          ✦
        </span>
      )}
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
