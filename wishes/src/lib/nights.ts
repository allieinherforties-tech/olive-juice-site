// Provisional pure helpers for the ritual calendar. Real timezone-aware
// scheduling arrives with the data-layer and email-engine deliverables;
// these date-only helpers exist so the placeholder page and its tests have
// something honest to exercise.

/** Total wishes in the ritual. */
export const NIGHT_COUNT = 13;

const MS_PER_DAY = 86_400_000;

/** Whole UTC day index for a date, ignoring clock time. */
function dayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      MS_PER_DAY,
  );
}

/**
 * Which ritual night a moment falls on: 1 is the first burn night,
 * NIGHT_COUNT is the reveal night. Returns 0 or negative before the first burn.
 */
export function ritualNight(now: Date, firstBurn: Date): number {
  return dayNumber(now) - dayNumber(firstBurn) + 1;
}

/**
 * The night-13 reveal opens only once all twelve burns are done
 * and the thirteenth night (or later) has arrived.
 */
export function isRevealOpen(night: number, burnedCount: number): boolean {
  return night >= NIGHT_COUNT && burnedCount >= NIGHT_COUNT - 1;
}
