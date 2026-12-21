import styles from "./CalendarAdd.module.css";

/**
 * Controls, not Copy Deck rows (the flagged-constants precedent): the
 * optional calendar add's labels, flagged in the PR for Allie's
 * copyedit. The event TITLES are deck rows (surface 16) — these two are
 * the affordance's own voice on the jar screens.
 */
const ADD_CONTROL = "Add the ritual to your calendar";
const SUBTLE_CONTROL = "or download the .ics file";

/**
 * The optional calendar add (Allie's approved upgrade): a quiet pair of
 * download links beside "Review my wishes" on every sealed screen —
 * thirteen events, 8pm local each night, a popup reminder on each.
 * Optional by construction: two links, nothing automatic, no state, no
 * fetch — the browser downloads the .ics and the ritual is untouched.
 *
 * The href carries the participant's calendar token (OD-9): an in-app
 * webview shares no cookies with Safari, so the session-cookie path
 * Allie's screenshot caught failing is no longer the only key. The
 * token never expires and never consumes, so a Dec 30 click still
 * lands. Presentational by design — the server pages that know the
 * participant mint the token and hand it down.
 */
export default function CalendarAdd({ token }: { token: string | null }) {
  // Token present: the cookie-less path (in-app webviews share no
  // cookies with Safari). Null: the session-cookie path, unchanged —
  // the route's friendly fallback catches any failure either way.
  const href = token
    ? `/api/calendar?token=${encodeURIComponent(token)}`
    : "/api/calendar";
  return (
    <div className={styles.wrap}>
      <a className="btn-quiet" href={href} download="13-wishes.ics">
        {ADD_CONTROL}
      </a>
      <a className={styles.subtle} href={href} download="13-wishes.ics">
        {SUBTLE_CONTROL}
      </a>
    </div>
  );
}
