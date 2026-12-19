"use client";

import { useState } from "react";
import { SIGNUP, WELCOME } from "@/lib/copy";
import styles from "./WelcomeScreen.module.css";

interface WelcomeScreenProps {
  lateJoiner: boolean;
  /** Signup failure, announced inline (SC 3.3.1) instead of an alert dialog. */
  error?: string | null;
  onSubmit: (firstName: string, email: string) => void;
}

/**
 * Surface 2 + 3 of the Copy Deck: the gift arrives, explains the ritual,
 * and asks for a first name (optional) and an email. Email is the only
 * required field; auth itself is magic-link (D3 wires the send).
 */
export default function WelcomeScreen({ lateJoiner, error, onSubmit }: WelcomeScreenProps) {
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");

  return (
    <main className={styles.welcome}>
      <h1 className={styles.headline}>{WELCOME.headline}</h1>
      <p className={styles.explanation}>{WELCOME.explanation}</p>
      <p className={styles.whatNext}>{WELCOME.whatHappensNext}</p>
      <p className={styles.firstFire}>
        {lateJoiner ? WELCOME.firstFireLineLateJoiner : WELCOME.firstFireLine}
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(firstName.trim(), email.trim());
        }}
      >
        <label className={styles.label}>
          {SIGNUP.firstNameLabel}
          <input
            className={styles.input}
            type="text"
            name="firstName"
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <span className={styles.helper}>{SIGNUP.firstNameHelper}</span>
        </label>
        <label className={styles.label}>
          {SIGNUP.emailLabel}
          <input
            className={styles.input}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <span className={styles.helper}>{SIGNUP.emailHelper}</span>
        </label>
        <button type="submit" className="btn-gold">
          {SIGNUP.submit}
        </button>
        <p className={styles.privacy}>{SIGNUP.privacyLine}</p>
      </form>
    </main>
  );
}
