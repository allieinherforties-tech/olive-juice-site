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
 * The href rides the session cookie (the participant is logged in on
 * this device by definition — the affordance only renders for a sealed
 * jar); the route's ?token= form stays for email/bookmark use.
 */
export default function CalendarAdd() {
  return (
    <div className={styles.wrap}>
      <a className="btn-quiet" href="/api/calendar" download="13-wishes.ics">
        {ADD_CONTROL}
      </a>
      <a className={styles.subtle} href="/api/calendar" download="13-wishes.ics">
        {SUBTLE_CONTROL}
      </a>
    </div>
  );
}
