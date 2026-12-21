"use client";

import { useEffect, useRef } from "react";
import { WELCOME } from "@/lib/copy";
import StorySketch from "./StorySketch";
import styles from "./StoryOverlay.module.css";

interface StoryOverlayProps {
  onClose: () => void;
  /** Trigger the close hands focus back to (SkylinePicker pattern). */
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

/**
 * The Door's letter (OD-4): Allie's welcome narrative, verbatim from
 * WELCOME.explanation — never retyped, never trimmed — typeset on the
 * paper tone. Dialog semantics follow the SkylinePicker precedent:
 * focus moves into the sheet on open, Escape closes, and focus returns
 * to the trigger (WCAG 2.4.3, 4.1.2).
 */
export default function StoryOverlay({ onClose, returnFocusRef }: StoryOverlayProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    // Capture the trigger at mount; closing unmounts the sheet and the
    // trigger takes focus back (SkylinePicker's close, via cleanup).
    const trigger = returnFocusRef?.current ?? null;
    return () => trigger?.focus();
  }, [returnFocusRef]);

  return (
    <div
      ref={dialogRef}
      className={styles.sheet}
      role="dialog"
      aria-label={WELCOME.storyLink}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <StorySketch className={styles.sketch} />
      <div className={styles.letter}>
        <p className={styles.narrative}>{WELCOME.explanation}</p>
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Close the story"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
