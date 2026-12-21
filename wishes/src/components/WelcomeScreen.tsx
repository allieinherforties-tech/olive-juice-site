"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { SIGNUP, WELCOME } from "@/lib/copy";
import {
  doorReducer,
  DOOR_FADE_MS,
  type DoorView,
} from "@/lib/door";
import StoryOverlay from "./StoryOverlay";
import styles from "./WelcomeScreen.module.css";

interface WelcomeScreenProps {
  /**
   * The Door's first-wish line, computed by the caller from the visitor's
   * own clock (the evergreen-date fix): the deck's late-joiner swap once
   * night 1 has lit, otherwise welcomeFirstFireLine — never a stale date.
   */
  firstFireLine: string;
  /** Signup failure, announced inline (SC 3.3.1) instead of an alert dialog. */
  error?: string | null;
  onSubmit: (firstName: string, email: string) => void;
  /**
   * Walkthrough-only pin: hold a specific Door view so a stage can review
   * the pre-fade sky or the open letter on purpose. Production renders
   * without it — the timer runs and the sky stands alone first. The seam
   * The seam RitualApp uses (error/onSubmit) is unchanged.
   */
  initialDoorView?: DoorView;
}

/**
 * The Door (OD-4, PR A): the sky, stars, jar, and candle render alone
 * for a beat, then the invitation fades in — the door line, the story
 * link, and the first-wish line. Combined page (Allie, Dec 20, supersedes
 * the PR #78 Begin-reveals-form pass): the signup form renders INLINE on
 * the same screen — no Begin step, no second reveal — with the deck's
 * helper text re-placed as small copy under the name and email fields;
 * the form shows only name, email, and the privacy line ("the next
 * space should ONLY BE name and email"). "the story behind this" opens
 * the letter overlay.
 *
 * The pre-fade beat must never read as loading (the audit's flagged
 * risk): the timer is short, the first tap/scroll/key skips it, reduced
 * motion skips it entirely, and the walkthrough pins the pre-fade sky
 * as a reviewable stage.
 */
export default function WelcomeScreen({
  firstFireLine,
  error,
  onSubmit,
  initialDoorView: pinned,
}: WelcomeScreenProps) {
  const [view, dispatch] = useReducer(
    doorReducer,
    pinned ?? { kind: "first-impression" as const },
  );
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const storyLinkRef = useRef<HTMLButtonElement>(null);

  // The beat: after DOOR_FADE_MS the invitation fades in. Reduced motion
  // (matchMedia, the BurnOverlay pattern) reveals instantly.
  useEffect(() => {
    if (pinned || view.kind !== "first-impression") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dispatch({ type: "reveal" });
      return;
    }
    const t = setTimeout(() => dispatch({ type: "reveal" }), DOOR_FADE_MS);
    return () => clearTimeout(t);
  }, [pinned, view.kind]);

  // First interaction skips the beat — a scroll or tap means "get on
  // with it". Listeners live only while the sky is wordless. They attach
  // in a layout effect: a listener must exist in the same commit that
  // paints the wordless sky, or a tap landing in the gap before React's
  // passive-effect flush is dropped and the door never opens (this race
  // ate the CI signup tests: locally the flush won, on CI it didn't).
  useLayoutEffect(() => {
    if (pinned || view.kind !== "first-impression") return;
    const skip = () => dispatch({ type: "reveal" });
    const events: [EventTarget, string, AddEventListenerOptions?][] = [
      [window, "pointerdown"],
      [window, "wheel", { passive: true }],
      [window, "touchmove", { passive: true }],
      [window, "keydown"],
    ];
    for (const [target, type, options] of events) {
      target.addEventListener(type, skip, options);
    }
    return () => {
      for (const [target, type, options] of events) {
        target.removeEventListener(type, skip, options);
      }
    };
  }, [pinned, view.kind]);

  if (view.kind === "first-impression") {
    return <main className={styles.welcome} />;
  }

  const overlayOpen = view.kind === "story-overlay";

  return (
    <main className={styles.welcome}>
      <div className={styles.invitation}>
        <h1 className={styles.headline}>{WELCOME.doorLine}</h1>
        {/* Dec 20 copy pass: the story link sits directly below the headline. */}
        <button
          ref={storyLinkRef}
          type="button"
          className={styles.storyLink}
          aria-expanded={overlayOpen}
          aria-haspopup="dialog"
          onClick={() =>
            dispatch({ type: overlayOpen ? "closeStory" : "openStory" })
          }
        >
          {WELCOME.storyLink}
        </button>
        <p className={styles.firstFire}>{firstFireLine}</p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {/* Combined page (Allie, Dec 20): the form is the invitation's
            last element — no Begin step in front of it. */}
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
            {/* Helper re-placed into the capture (Allie, Dec 20): small
                copy under the field, deck surface 3 verbatim. Stays
                (her second correction of the removal pass). */}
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
            {/* Verbatim deck copy (deck sync Dec 20, PR #84): Allie
                trimmed the helper's second sentence — timing lives in
                the first-wish line above. Stays on the landing page
                (her Dec 20 correction reversed the removal pass). */}
            <span className={styles.helper}>{SIGNUP.emailHelper}</span>
          </label>
          <button type="submit" className="btn-gold">
            {SIGNUP.submit}
          </button>
          <p className={styles.privacy}>{SIGNUP.privacyLine}</p>
        </form>
      </div>
      {overlayOpen ? (
        <StoryOverlay
          onClose={() => dispatch({ type: "closeStory" })}
          returnFocusRef={storyLinkRef}
        />
      ) : null}
    </main>
  );
}
