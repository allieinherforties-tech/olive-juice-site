// The ritual schedule core: which night's fire is lit, what may burn,
// and when the reveal opens — all in the participant's own timezone.

/** Total wishes in the ritual. */
export const NIGHT_COUNT = 13;

/** The ritual's first burn date, in every participant's local calendar. */
export const FIRST_BURN_LOCAL_DATE = "2026-12-21";

/** The hour each night's fire lights, participant-local: 8pm. */
export const LIGHTING_HOUR_LOCAL = 20;

const MS_PER_DAY = 86_400_000;

/**
 * Night N's local calendar date, YYYY-MM-DD: night 1 lights on
 * FIRST_BURN_LOCAL_DATE and each later night one local day after the
 * last — night 12 is Jan 1's burn, night 13 the Jan 2 reveal. The same
 * mapping the calendar invite rides, so the .ics and the app can never
 * disagree about when a night lights. Throws outside nights 1–13.
 */
export function ritualNightLocalDate(night: number): string {
  if (night < 1 || night > NIGHT_COUNT) {
    throw new Error(`ritualNightLocalDate: night ${night} out of range 1–${NIGHT_COUNT}`);
  }
  const dayNumber =
    dayNumberFromLocalDate(FIRST_BURN_LOCAL_DATE) + (night - 1);
  const utc = new Date(dayNumber * MS_PER_DAY);
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${month}-${day}`;
}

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
 * The reveal opens on night TWELVE — local Jan 1 at 8pm, one night earlier
 * than the calendar's night 13 (Allie's Dec 31 spec change) — once the
 * twelve burns are done. The burn count stays a necessary condition: a
 * participant behind on burns keeps the standard locked/catch-up state
 * and meets the keeper only after burning down to the final wish, so two
 * sealed slips never sit beside a revealed keepsake. Night arithmetic
 * rides litNight's IANA zones (Pacific/Chatham included), and the
 * night-13 email keeps its own Jan 2 schedule.
 */
export function isRevealOpen(night: number, burnedCount: number): boolean {
  return night >= NIGHT_COUNT - 1 && burnedCount >= NIGHT_COUNT - 1;
}

/** How the first fire names itself in copy, in the participant's own clock. */
export type FirstFireTiming = "tonight" | "tomorrow" | "date";

/**
 * Which Night-1 boundary is next for this participant, in their local
 * time — the phrase every "first fire" sentence substitutes at render
 * (Allie approved making the date dynamic: "You can change this!").
 *
 * Before night 1 has lit, the boundary is FIRST_BURN_LOCAL_DATE at 8pm:
 * "tonight" on the day itself, "tomorrow" the day before, the spoken
 * date further out. Once night 1 has lit anywhere, a late joiner's
 * first fire is their own next local 8pm — today before 8pm, otherwise
 * tomorrow (never further than a day out once the ritual has begun).
 */
export function firstFireTiming(now: Date, timeZone: string): FirstFireTiming {
  if (litNight(now, timeZone) === 0) {
    const dayDelta =
      dayNumberFromLocalDate(localDate(now, timeZone)) -
      dayNumberFromLocalDate(FIRST_BURN_LOCAL_DATE);
    if (dayDelta === 0) return "tonight";
    if (dayDelta === -1) return "tomorrow";
    return "date";
  }
  return localHour(now, timeZone) < LIGHTING_HOUR_LOCAL ? "tonight" : "tomorrow";
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

function ordinalSuffix(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return "th";
  switch (day % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

/**
 * The Night-1 calendar date spoken, derived from FIRST_BURN_LOCAL_DATE so
 * no copy string hardcodes it: "December 21", or ordinal style for the
 * Door's own phrasing ("December 21st").
 */
export function firstFireDateLabel(
  style: "plain" | "ordinal" = "plain",
): string {
  const [, month, day] = FIRST_BURN_LOCAL_DATE.split("-").map(Number);
  const label = `${MONTHS[month - 1]} ${day}`;
  return style === "ordinal" ? `${label}${ordinalSuffix(day)}` : label;
}
