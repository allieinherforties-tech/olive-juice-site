"use client";

import { useReducer } from "react";
import CalendarAdd from "@/components/CalendarAdd";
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
import welcomeStyles from "./WelcomeScreen.module.css";
import styles from "./WritingDesk.module.css";

/**
 * Controls and notices, not Copy Deck rows (the WritingDesk
 * flagged-constants precedent): functional labels, flagged in the PR for
 * Allie's copyedit. The edit notice mirrors the beginning email's approved
 * sentence — her words stay hers until the first fire lands.
 */
const BACK_CONTROL = "Back";
const NEXT_CONTROL = "Next";
const SHOW_ALL_CONTROL = "Show all";
const ONE_AT_A_TIME_CONTROL = "One at a time";
const BACK_TO_JAR_CONTROL = "Back to the jar";
const SAVE_CONTROL = "Save my changes";
const TITLE = "Your thirteen wishes.";
const EDIT_NOTICE =
  "Edit right up until your first wish burns — after that, the jar keeps them exactly as written.";
const READ_ONLY_NOTICE =
  "Your wishes are sealed in as written — the jar keeps them for you.";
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
 * Surface 5b — the post-seal review (Allie's Dec 21 review). A sealed
 * participant's landing: all thirteen entries together, each editable
 * while the edit window stands (sealed, zero burns — lib/ritual's
 * editWindowOpen). After the Night 1 burn completes the same view renders
 * READ-ONLY: the thirteen visible, no edit affordance anywhere. The save
 * re-enters the same store path the fold used; the server re-checks the
 * window and 409s a closed one, so this screen never trusts itself.
 */
export default function ReviewDesk({
  wishes,
  editable,
  saveFailed,
  calendarToken,
  onSave,
  onBack,
  initialView = { kind: "list" },
}: {
  /** The thirteen sealed entries, ordinal order — her own words. */
  wishes: string[];
  /** The edit window is open (sealed, zero burns). */
  editable: boolean;
  /** The last save failed (network or 5xx): surfaced, never swallowed. */
  saveFailed?: boolean;
  /** The participant's calendar token (OD-9), passed through to the
   *  sealed screens' download pair — null keeps the session-cookie href. */
  calendarToken?: string | null;
  onSave: (wishes: string[]) => void;
  onBack: () => void;
  /** The walkthrough pins views; the ritual lands on the full list. */
  initialView?: DeskInitialView;
}) {
  const [state, dispatch] = useReducer(
    deskReducer,
    initialView,
    (view) => createDeskState(wishes, view),
  );
  const { wishes: drafts, index, view } = state;
  const complete = isComplete(drafts);

  return (
    <main className={styles.desk}>
      <h1 className={styles.title}>{TITLE}</h1>
      {editable ? (
        view === "list" ? (
          <>
            <div className={styles.slips}>
              {drafts.map((wish, i) => (
                <div key={i} className={styles.slipRow}>
                  <span className={styles.number} aria-hidden="true">
                    {i + 1}
                  </span>
                  <textarea
                    className={styles.textarea}
                    aria-label={slipLabel(i)}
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
        ) : (
          <>
            <p className={styles.slipCount} aria-hidden="true">
              {slipLabel(index)}
            </p>
            <textarea
              className={styles.textarea}
              aria-label={slipLabel(index)}
              rows={3}
              value={drafts[index]}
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
        )
      ) : (
        <div className={styles.slips}>
          {drafts.map((wish, i) => (
            <div key={i} className={styles.slipRow}>
              <span className={styles.number} aria-hidden="true">
                {i + 1}
              </span>
              {/* Read-only after the Night 1 burn: her words as folded,
                  rendered as text — no input anywhere to edit them. */}
              <p className={styles.readOnlySlip}>{wish}</p>
            </div>
          ))}
        </div>
      )}
      {editable ? (
        <button
          type="button"
          className="btn-gold"
          disabled={!complete}
          onClick={() => onSave(drafts.map((w) => w.trim()))}
        >
          {SAVE_CONTROL}
        </button>
      ) : null}
      <p className={styles.notice}>{editable ? EDIT_NOTICE : READ_ONLY_NOTICE}</p>
      {saveFailed ? (
        // The optimistic drafts stand; the notice says the server paused
        // and the next save retries — same contract as the burn path.
        <p className={welcomeStyles.error} role="alert">
          The save didn’t land — check the connection and try again.
        </p>
      ) : null}
      <button type="button" className="btn-quiet" onClick={onBack}>
        {BACK_TO_JAR_CONTROL}
      </button>
      {/* The optional calendar add (Allie's approved upgrade): the same
          download pair the jar screens show, here beside the review's own
          back control — optional by construction, no state change. */}
      <CalendarAdd token={calendarToken ?? null} />
    </main>
  );
}
