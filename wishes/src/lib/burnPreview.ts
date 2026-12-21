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

/** The staging time machine's localStorage key. Staging-only: the anchor
 *  is read and written only when the preview flag (BURN_PREVIEW=1) is set
 *  on the deploy. */
const NIGHT_ANCHOR_KEY = "wishes.nightAnchor";

/**
 * The staging time machine's persisted night anchor — the night the app
 * believes is "tonight". Fails closed: without the preview flag this
 * returns null without touching storage, so a leaked key changes nothing
 * in production. A malformed value is dropped, not trusted.
 */
export function persistedNightAnchor(
  previewEnabled: boolean,
  storage: Pick<Storage, "getItem"> | null,
): number | null {
  if (!previewEnabled || !storage) return null;
  try {
    const raw = storage.getItem(NIGHT_ANCHOR_KEY);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n <= NIGHT_COUNT ? n : null;
  } catch (error: unknown) {
    // Surfaced, not swallowed: private-mode storage failure must not
    // break the ritual — the machine falls back to the real clock.
    console.error("Failed to read the night anchor", error);
    return null;
  }
}

/** Persist (or clear, with null) the night anchor. Best-effort by design:
 *  a storage failure logs and moves on — the override still holds for
 *  this visit, and the ritual never blocks on tooling. */
export function storeNightAnchor(
  previewEnabled: boolean,
  storage: Pick<Storage, "setItem" | "removeItem"> | null,
  night: number | null,
): void {
  if (!previewEnabled || !storage) return;
  try {
    if (night === null) storage.removeItem(NIGHT_ANCHOR_KEY);
    else storage.setItem(NIGHT_ANCHOR_KEY, String(night));
  } catch (error: unknown) {
    console.error("Failed to persist the night anchor", error);
  }
}
