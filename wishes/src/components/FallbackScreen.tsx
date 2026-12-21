"use client";

import { useState } from "react";
import { ERRORS, MAGIC_LINK } from "@/lib/copy";
import styles from "./WelcomeScreen.module.css";

/** The support line joins email text between the lead and tail so the
 * whole sentence reads as one quiet line. */
export function supportLineText(): string {
  return `${MAGIC_LINK.supportLead}${MAGIC_LINK.supportEmail}${MAGIC_LINK.supportTail}`;
}

/**
 * Surface 11 of the Copy Deck — the magic-link fallback. Every visit that
 * doesn't hold a valid key lands here: expired link, reused link, or a
 * direct visit. One email field, one button, and a fresh key on the way.
 * The stale-key line (surface 12) precedes the prompt after a dead link.
 */
export default function FallbackScreen({ staleKey = false }: { staleKey?: boolean }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  return (
    <main className={styles.welcome}>
      {/* Review finding 8: the question leads; the stale-key reason sits
          beneath it, demoted — reason-first read in the wrong order.
          Dec 20 copy pass: the stale-key screen asks its own prompt
          (“your new link”). */}
      <h1 className={styles.headline}>
        {staleKey ? MAGIC_LINK.stalePrompt : MAGIC_LINK.prompt}
      </h1>
      {staleKey ? <p className={styles.staleNote}>{ERRORS.expiredLink}</p> : null}
      {sent ? (
        <>
          {/* Deck row 'Sent confirmation' (Dec 20 deck sync): the block is
              Allie's two lines — confirmation, next step — and the way
              back. */}
          <p className={styles.whatNext}>{MAGIC_LINK.sentConfirmation}</p>
          <p className={styles.whatNext}>{MAGIC_LINK.spamNote}</p>
          <p className={styles.whatNext}>{MAGIC_LINK.firstStep}</p>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              setSent(false);
              // A mis-typed address retries from a live button: the send
              // lock releases with the confirmation.
              setSending(false);
            }}
          >
            {MAGIC_LINK.goBack}
          </button>
        </>
      ) : (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (sending) return;
            setSending(true);
            fetch("/api/auth/consume", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email: email.trim() }),
            })
              .then((response) => {
                if (!response.ok) throw new Error(`send failed: ${response.status}`);
                setSent(true);
              })
              .catch((error: unknown) => {
                // Surfaced, not swallowed: the retry path stays available.
                console.error("Magic-link send failed", error);
                setSending(false);
              });
          }}
        >
          <label className={styles.label}>
            <input
              className={styles.input}
              type="email"
              name="email"
              aria-label="Email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className="btn-gold" disabled={sending}>
            {MAGIC_LINK.button}
          </button>
        </form>
      )}
      {/* Allie's support line (Dec 21 approval): one quiet line reachable
          from both states — the email is the only link; the text invitation
          stays plain words by her no-number decision. */}
      <p className={styles.supportLine}>
        {MAGIC_LINK.supportLead}
        <a href={`mailto:${MAGIC_LINK.supportEmail}`}>
          {MAGIC_LINK.supportEmail}
        </a>
        {MAGIC_LINK.supportTail}
      </p>
    </main>
  );
}
