"use client";

import { useState } from "react";
import styles from "./BurnPreviewBar.module.css";
import { DELETE_FLOW } from "@/lib/copy";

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
 *
 * Start fresh is two-step (OD-7 D2): the first tap only arms a confirm
 * state that names the cost; the second tap fires. Cancel or a blur out
 * of the machine disarms, and nothing is sent until the confirm tap.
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
  const [armed, setArmed] = useState(false);
  const disarm = (): void => setArmed(false);

  return (
    <div
      className={`${styles.bar} ${armed ? styles.armed : ""}`}
      role="group"
      aria-label="Night machine controls"
      data-burn-preview-bar=""
      onBlur={(event) => {
        // A blur to anywhere outside the machine disarms: the cost-naming
        // copy must be on screen whenever the confirm tap is possible.
        const leaving =
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget);
        if (leaving) disarm();
      }}
    >
      {/*
        While armed the machine strips to the decision: label, cost,
        confirm, cancel. The stepping controls would only be noise — and
        the entry button keeps its DOM node (see the keyed children below).
      */}
      {!armed && (
        <>
          <button
            type="button"
            className={styles.button}
            onClick={() => onStep(-1)}
            aria-label="Step to an earlier night"
          >
            −
          </button>
        </>
      )}
      <span className={styles.label}>
        Night {night} of 13 · {folded} folded · {stars} {stars === 1 ? "star" : "stars"}
      </span>
      {!armed && (
        <>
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
        </>
      )}
      {[
        // Keyed so the entry button survives arming as the SAME DOM node —
        // arming must not unmount the focused element (its blur would
        // trip the disarm below). It relabels into the confirm button.
        armed ? (
          <span key="confirm-text" className={styles.confirmText} role="note">
            {DELETE_FLOW.confirmation}
          </span>
        ) : null,
        <button
          key="start-fresh"
          type="button"
          className={styles.reset}
          onClick={armed ? onStartFresh : () => setArmed(true)}
          disabled={freshing}
          aria-label="Start fresh: clear this account's ritual state and return to the welcome"
        >
          {freshing ? "clearing…" : armed ? DELETE_FLOW.confirmButton : "Start fresh"}
        </button>,
        armed ? (
          <button
            key="cancel"
            type="button"
            className={styles.reset}
            onClick={disarm}
            disabled={freshing}
          >
            {DELETE_FLOW.cancelButton}
          </button>
        ) : null,
      ]}
    </div>
  );
}
