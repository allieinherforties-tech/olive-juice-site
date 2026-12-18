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
export default function BurnOverlay({ onComplete, skipLabel = "Skip" }: BurnOverlayProps) {
  const [phase, setPhase] = useState<BurnPhase>(initialBurnPhase);
  const completedRef = useRef(false);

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

  return (
    <div className={styles.overlay} role="status" aria-live="polite" data-phase={phase}>
      {phase === "folded" || phase === "burning" ? (
        <div className={`${styles.slip} ${phase === "burning" ? styles.burning : ""}`} />
      ) : phase === "smoke" ? (
        <div className={styles.smoke}>{puffs}</div>
      ) : (
        <span className={styles.star} aria-label="A star joins the sky">
          ✦
        </span>
      )}
      {skipLabel && !isBurnTerminal(phase) ? (
        <button
          type="button"
          className="btn-quiet"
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
