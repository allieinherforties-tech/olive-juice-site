"use client";

import { useState } from "react";
import { ERRORS, MAGIC_LINK } from "@/lib/copy";
import styles from "./WelcomeScreen.module.css";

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
          beneath it, demoted — reason-first read in the wrong order. */}
      <h1 className={styles.headline}>{MAGIC_LINK.prompt}</h1>
      {staleKey ? <p className={styles.staleNote}>{ERRORS.expiredLink}</p> : null}
      {sent ? (
        <p className={styles.whatNext}>{MAGIC_LINK.sentConfirmation}</p>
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
    </main>
  );
}
