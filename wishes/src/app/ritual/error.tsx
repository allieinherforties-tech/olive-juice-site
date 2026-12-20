"use client";

import { ERRORS } from "@/lib/copy";
import welcomeStyles from "@/components/WelcomeScreen.module.css";

/**
 * Error boundary for the ritual landing (PR #68's flagged follow-up): a
 * server-side failure — the database unreachable, the API down — renders
 * this styled screen with a retry, not the framework's default error
 * page. Same rule as the client 5xx path (punch item 3): the jar is
 * stuck, never the participant. The reset re-runs the server render.
 */
export default function RitualError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Surfaced, not swallowed: the digest reaches the console for staging
  // diagnosis while the participant sees only the human line.
  console.error("Ritual landing failed", error);
  return (
    <main className={welcomeStyles.welcome}>
      <h1 className={welcomeStyles.headline}>{ERRORS.serverStuck}</h1>
      <button type="button" className="btn-gold" onClick={reset}>
        {ERRORS.retry}
      </button>
    </main>
  );
}
