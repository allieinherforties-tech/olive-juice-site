"use client";

import { useState } from "react";
import { INVITE } from "@/lib/copy";
import styles from "./FriendInvite.module.css";

/**
 * The send-to-a-friend invite (work order OD-8): a quiet control beside
 * "Review my wishes" and the calendar add on every sealed jar screen.
 * Opening reveals a two-field form (friend's email, optional note) and
 * posts to /api/invite, which gates on the session and SENDING_ENABLED
 * and enforces the jar's lifetime cap server-side.
 *
 * States per the off-happy-path bar: the closed form is the empty state;
 * "Sending…" is the loading state; the inline error lines (validation,
 * the 429 cap, network/5xx) are the error states, each naming the
 * recovery. Nothing here renders wish content, and the email the route
 * sends carries only the plain site URL plus the note.
 */
export default function FriendInvite() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<
    "idle" | "sending" | "sent" | "capped" | "invalid" | "failed"
  >("idle");

  const submit = (): void => {
    if (state === "sending") return;
    setState("sending");
    void (async () => {
      try {
        const response = await fetch("/api/invite", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ friendEmail: email, note }),
          cache: "no-store",
        });
        if (response.ok) {
          setState("sent");
          return;
        }
        if (response.status === 429) {
          setState("capped");
        } else if (response.status === 400) {
          setState("invalid");
        } else {
          // 401 (a dead session) and 5xx land here: the form stays
          // usable, the failure is surfaced, never swallowed.
          setState("failed");
        }
      } catch {
        // A dead network reaches the same honest failure line.
        setState("failed");
      }
    })();
  };

  if (!open) {
    return (
      <button
        type="button"
        className="btn-quiet"
        onClick={() => setOpen(true)}
      >
        {INVITE.openControl}
      </button>
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {state === "sent" ? (
        <p className={styles.confirmation} role="status">
          {INVITE.sentConfirmation}
        </p>
      ) : (
        <>
          <label className={styles.label}>
            {INVITE.emailLabel}
            <input
              className={styles.input}
              type="email"
              name="friendEmail"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className={styles.label}>
            {INVITE.noteLabel}
            <textarea
              className={styles.input}
              name="note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {state === "capped" ? (
            <p className={styles.error} role="alert">
              {INVITE.capped}
            </p>
          ) : null}
          {state === "invalid" ? (
            <p className={styles.error} role="alert">
              {INVITE.invalidEmail}
            </p>
          ) : null}
          {state === "failed" ? (
            <p className={styles.error} role="alert">
              {INVITE.failed}
            </p>
          ) : null}
          <button
            type="submit"
            className="btn-gold"
            disabled={state === "sending"}
          >
            {state === "sending" ? INVITE.sending : INVITE.send}
          </button>
        </>
      )}
    </form>
  );
}
