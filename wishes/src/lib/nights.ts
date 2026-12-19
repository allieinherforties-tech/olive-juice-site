// The ritual schedule core: which night's fire is lit, what may burn,
// and when the reveal opens — all in the participant's own timezone.

/** Total wishes in the ritual. */
export const NIGHT_COUNT = 13;

/** The ritual's first burn date, in every participant's local calendar. */
export const FIRST_BURN_LOCAL_DATE = "2026-12-21";

/** The hour each night's fire lights, participant-local: 8pm. */
export const LIGHTING_HOUR_LOCAL = 20;

const MS_PER_DAY = 86_400_000;

/** Whole-day index for a local YYYY-MM-DD date. */
export function dayNumberFromLocalDate(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** The participant's local calendar date, YYYY-MM-DD. Throws on an unknown zone. */
export function localDate(now: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD, stable and sortable.
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/** The participant's local hour, 0–23. Throws on an unknown zone. */
export function localHour(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === "hour")?.value;
  const parsed = Number(hour);
  if (!Number.isInteger(parsed)) {
    throw new Error(`could not resolve local hour for timezone ${timeZone}`);
  }
  return parsed;
}

/**
 * Which night's fire is lit at `now` in the participant's timezone — and
 * therefore which wish can burn. Night N lights at 8pm local on
 * FIRST_BURN_LOCAL_DATE + (N-1) days and stays burnable until night N+1
 * lights (a 24-hour window in local wall-clock terms; DST nights run 23
 * or 25 real hours). 0 means the first fire has not been lit yet: nothing
 * burns.
 */
export function litNight(now: Date, timeZone: string): number {
  const day =
    dayNumberFromLocalDate(localDate(now, timeZone)) -
    dayNumberFromLocalDate(FIRST_BURN_LOCAL_DATE);
  const hoursSinceLighting =
    day * 24 + localHour(now, timeZone) - LIGHTING_HOUR_LOCAL;
  return hoursSinceLighting < 0
    ? 0
    : Math.floor(hoursSinceLighting / 24) + 1;
}

/**
 * The night-13 reveal opens only once all twelve burns are done
 * and the thirteenth night (or later) has arrived.
 */
export function isRevealOpen(night: number, burnedCount: number): boolean {
  return night >= NIGHT_COUNT && burnedCount >= NIGHT_COUNT - 1;
}
