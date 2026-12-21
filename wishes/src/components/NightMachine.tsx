"use client";

import styles from "./BurnPreviewBar.module.css";

interface NightMachineProps {
  /** The night currently on display (anchor or the real clock). */
  night: number;
  /** Wishes still folded in the jar. */
  folded: number;
  /** Stars landed so far. */
  stars: number;
  /** Step to an earlier (−1) or later (+1) previewed night. */
  onStep: (delta: number) => void;
  /** Drop the anchor and ride the real clock again. */
  onNow: () => void;
  /** The one-tap start-fresh: deletion + back to the Door. */
  onStartFresh: () => void;
  /** Between tap and reload — the button reads its own action. */
  freshing: boolean;
}

/**
 * Staging-only time machine (BURN_PREVIEW=1 on the staging project; the
 * server page never mounts it without the flag). One bar that tells Allie
 * where she stands — night, folded wishes, landed stars — and moves her:
 * − / + step the night (persisted across reloads on this device), `now`
 * returns to the real calendar, and `Start fresh` deletes the account's
 * ritual state and lands her back at the Door.
 */
export default function NightMachine({
  night,
  folded,
  stars,
  onStep,
  onNow,
  onStartFresh,
  freshing,
}: NightMachineProps) {
  return (
    <div className={styles.bar} role="group" aria-label="Night machine controls" data-burn-preview-bar="">
      <button
        type="button"
        className={styles.button}
        onClick={() => onStep(-1)}
        aria-label="Step to an earlier night"
      >
        −
      </button>
      <span className={styles.label}>
        Night {night} of 13 · {folded} folded · {stars} {stars === 1 ? "star" : "stars"}
      </span>
      <button
        type="button"
        className={styles.button}
        onClick={() => onStep(1)}
        aria-label="Step to a later night"
      >
        +
      </button>
      <button
        type="button"
        className={styles.reset}
        onClick={onNow}
        aria-label="Back to the real night"
      >
        now
      </button>
      <button
        type="button"
        className={styles.reset}
        onClick={onStartFresh}
        disabled={freshing}
        aria-label="Start fresh: clear this account's ritual state and return to the welcome"
      >
        {freshing ? "clearing…" : "Start fresh"}
      </button>
    </div>
  );
}
