"use client";

import { useReducer } from "react";
import { editNoticeLine, WRITING } from "@/lib/copy";
import { useClientNow } from "@/lib/useClientNow";
import { NIGHT_COUNT } from "@/lib/nights";
import type { DeskInitialView } from "@/lib/writingDesk";
import {
  advance,
  createDeskState,
  editWish,
  goBack,
  isComplete,
  showList,
  showStepper,
  slipLabel,
} from "@/lib/writingDesk";
import styles from "./WritingDesk.module.css";

interface WritingDeskProps {
  initial: string[];
  onSave: (wishes: string[]) => void;
  /**
   * Optional pin for the walkthrough (the WelcomeScreen initialDoorView
   * precedent): live callers take the default, first slip of the stepper.
   */
  initialView?: DeskInitialView;
}

/**
 * Stepper controls, not Copy Deck rows (the RitualApp flagged-constants
 * precedent): functional labels, flagged in the PR for Allie's copyedit.
 */
const BACK_CONTROL = "Back";
const NEXT_CONTROL = "Next";
const SHOW_ALL_CONTROL = "Show all";
const ONE_AT_A_TIME_CONTROL = "One at a time";

type DeskAction =
  | { type: "edit"; slipIndex: number; value: string }
  | { type: "advance" }
  | { type: "back" }
  | { type: "showList" }
  | { type: "showStepper" };

function deskReducer(state: ReturnType<typeof createDeskState>, action: DeskAction) {
  switch (action.type) {
    case "edit":
      return editWish(state, action.slipIndex, action.value);
    case "advance":
      return advance(state);
    case "back":
      return goBack(state);
    case "showList":
      return showList(state);
    case "showStepper":
      return showStepper(state);
  }
}

/**
 * Surface 4: the Writing Desk, one slip at a time (OD-4, PR B). The desk
 * whisper frames the stepper, "Show all" opens the thirteen-slip list with
 * the framing guidance, and the fold stays the one atomic save — editable
 * until the jar seals at the first burn (the parent gates this screen on
 * `sealedAt`, so no edit path exists after sealing). No autosave: nothing
 * persists before the fold.
 */
export default function WritingDesk({ initial, onSave, initialView }: WritingDeskProps) {
  const [state, dispatch] = useReducer(
    deskReducer,
    initialView,
    (view) => createDeskState(initial, view),
  );
  // The edit notice's first-fire phrase rides the visitor's own clock (the
  // evergreen-date fix) — useClientNow is null until mounted, so SSR HTML
  // never bakes the server's zone into it; the deck's December sentence
  // stands until the client clock arrives, then the true moment replaces it.
  const now = useClientNow();
  const editNotice = now
    ? editNoticeLine(now, Intl.DateTimeFormat().resolvedOptions().timeZone)
    : WRITING.editNotice;
  const { wishes, index, view } = state;
  const complete = isComplete(wishes);

  return (
    <main className={styles.desk}>
      <h1 className={styles.title}>{WRITING.title}</h1>
      {view === "stepper" ? (
        <>
          {/* Dec 20 sweep (punch item 9): the nudge leads the stepper as
              three short lines — tired eyes scan, they don't parse. */}
          <p className={styles.whisper}>{WRITING.guidance}</p>
          <p className={styles.slipCount} aria-hidden="true">
            {slipLabel(index)}
          </p>
          <textarea
            className={styles.textarea}
            aria-label={slipLabel(index)}
            placeholder={WRITING.slipPlaceholder}
            rows={3}
            value={wishes[index]}
            onChange={(e) =>
              dispatch({ type: "edit", slipIndex: index, value: e.target.value })
            }
          />
          <div className={styles.controls}>
            <button
              type="button"
              className="btn-quiet"
              disabled={index === 0}
              onClick={() => dispatch({ type: "back" })}
            >
              {BACK_CONTROL}
            </button>
            <button
              type="button"
              className="btn-quiet"
              disabled={index === NIGHT_COUNT - 1}
              onClick={() => dispatch({ type: "advance" })}
            >
              {NEXT_CONTROL}
            </button>
            <button
              type="button"
              className="btn-quiet"
              aria-expanded={false}
              onClick={() => dispatch({ type: "showList" })}
            >
              {SHOW_ALL_CONTROL}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={styles.slips}>
            {wishes.map((wish, i) => (
              <div key={i} className={styles.slipRow}>
                <span className={styles.number} aria-hidden="true">
                  {i + 1}
                </span>
                <textarea
                  className={styles.textarea}
                  aria-label={slipLabel(i)}
                  placeholder={WRITING.slipPlaceholder}
                  rows={2}
                  value={wish}
                  onChange={(e) =>
                    dispatch({ type: "edit", slipIndex: i, value: e.target.value })
                  }
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-quiet"
            aria-expanded={true}
            onClick={() => dispatch({ type: "showStepper" })}
          >
            {ONE_AT_A_TIME_CONTROL}
          </button>
        </>
      )}
      <button
        type="button"
        className="btn-gold"
        disabled={!complete}
        onClick={() => onSave(wishes.map((w) => w.trim()))}
      >
        {WRITING.save}
      </button>
      <p className={styles.notice}>{editNotice}</p>
    </main>
  );
}
