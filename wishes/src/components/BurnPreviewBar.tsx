"use client";

import styles from "./BurnPreviewBar.module.css";

interface BurnPreviewBarProps {
  /** The night currently on display (override or the real clock). */
  night: number;
  /** Step to an earlier (−1) or later (+1) previewed night. */
  onStep: (delta: number) => void;
  /** Drop the override and ride the real clock again. */
  onReset: () => void;
}

/**
 * Staging-only night stepper for the burn preview (BURN_PREVIEW=1 on the
 * staging project; the server page never mounts it without the flag).
 * Lets one sitting walk several nights — each burn adds its star, and
 * stepping to night 13 opens the reveal once twelve are burned.
 */
export default function BurnPreviewBar({
  night,
  onStep,
  onReset,
}: BurnPreviewBarProps) {
  return (
    <div className={styles.bar} role="group" aria-label="Burn preview controls">
      <button
        type="button"
        className={styles.button}
        onClick={() => onStep(-1)}
        aria-label="Preview an earlier night"
      >
        −
      </button>
      <span className={styles.label}>
        Preview · night {night} of 13
      </span>
      <button
        type="button"
        className={styles.button}
        onClick={() => onStep(1)}
        aria-label="Preview a later night"
      >
        +
      </button>
      <button
        type="button"
        className={styles.reset}
        onClick={onReset}
        aria-label="Back to the real night"
      >
        now
      </button>
    </div>
  );
}
