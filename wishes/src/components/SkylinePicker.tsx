"use client";

import { useEffect, useRef, useState } from "react";
import { SKYLINE } from "@/lib/copy";
import { SKYLINES } from "@/lib/skyline";
import styles from "./SkylinePicker.module.css";

interface SkylinePickerProps {
  /** The city key currently shown (catalog id of the resolved skyline). */
  currentId: string;
  onPick: (cityKey: string) => void;
}

/**
 * The Copy Deck's surface 13: a tiny "Update my window scene" link near the window that
 * opens the one-tap city picker. Tapping a view applies it immediately —
 * one tap, no confirm step — and marks the current one.
 *
 * The trigger stays mounted while the picker is open (aria-expanded, like a
 * disclosure), so keyboard focus never lands on a vanished button; Escape
 * and closing return focus to it (WCAG 2.4.3, 4.1.2).
 */
export default function SkylinePicker({ currentId, onPick }: SkylinePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) dialogRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.link}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        {SKYLINE.notMyView}
      </button>
      {open ? (
        <div
          ref={dialogRef}
          className={styles.picker}
          role="dialog"
          aria-label={SKYLINE.pickerTitle}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <p className={styles.title}>{SKYLINE.pickerTitle}</p>
          <div className={styles.options}>
            {SKYLINES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.option} ${s.id === currentId ? styles.current : ""}`}
                aria-pressed={s.id === currentId}
                onClick={() => {
                  onPick(s.id);
                  close();
                }}
              >
                {s.label}
                {s.id === currentId ? <span aria-hidden="true"> ✓</span> : null}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${styles.link} ${styles.close}`}
            onClick={close}
            aria-label="Close the picker"
          >
            ✕
          </button>
        </div>
      ) : null}
    </>
  );
}
