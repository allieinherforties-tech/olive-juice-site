import {
  FIRST_BURN_LOCAL_DATE,
  NIGHT_COUNT,
  dayNumberFromLocalDate,
  localDate,
  localHour,
} from "@/lib/nights";

/**
 * Timezone-aware ritual scheduling (spec D6): each participant's send
 * fires at 8pm in their own stored timezone, via the hourly Vercel cron.
 * All computations use the IANA tz database through Intl — no offsets
 * hardcoded, DST handled by the platform (Dec 21–Jan 2 sits inside one
 * DST regime for US zones; southern-hemisphere zones are handled too,
 * since Intl applies each zone's real rules). The timezone primitives
 * and the first-burn date live in the schedule core (lib/nights).
 */

/** The hour of the nightly send, local time: 8pm. */
export const SEND_HOUR_LOCAL = 20;

/**
 * Which ritual night the participant is living through at `now`, in their
 * own timezone: 1 on their first burn night, 13 on the reveal. Returns a
 * value < 1 before the ritual or > NIGHT_COUNT after it — both mean
 * "no send tonight".
 */
export function currentRitualNight(now: Date, timeZone: string): number {
  const today = dayNumberFromLocalDate(localDate(now, timeZone));
  const firstBurn = dayNumberFromLocalDate(FIRST_BURN_LOCAL_DATE);
  return today - firstBurn + 1;
}

/**
 * Is this participant in their send window right now? The hourly cron
 * evaluates this once an hour; the window is the whole local 8pm hour,
 * so a cron run delayed a few minutes still lands.
 */
export function inSendWindow(now: Date, timeZone: string): boolean {
  return localHour(now, timeZone) === SEND_HOUR_LOCAL;
}

/** True when the night is one the app emails about (1–13). */
export function isRitualNight(night: number): boolean {
  return night >= 1 && night <= NIGHT_COUNT;
}
