import { NIGHT_COUNT } from "./nights";

/**
 * Staging-only burn preview (the "Allie wants to see the fire" seam).
 *
 * The server page gates this on BURN_PREVIEW=1 — an env var set on the
 * staging project and absent from every production config. The gate is
 * fail-closed: with the flag off, `previewNightOverride` returns null
 * without reading the URL, so a leaked `?night` query param changes
 * nothing in production.
 */
export function previewNightOverride(
  previewEnabled: boolean,
  search: string | null,
): number | null {
  if (!previewEnabled || search === null) return null;
  const raw = new URLSearchParams(search).get("night");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** Step the previewed night, clamped to the ritual's 0–13 range. */
export function stepNight(current: number, delta: number): number {
  return Math.min(NIGHT_COUNT, Math.max(0, current + delta));
}
