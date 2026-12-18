/**
 * Skyline seam. D5 slots city-keyed personalization in behind this interface;
 * D4 ships the static Big Sky, Montana default — the wide-open dark-sky view
 * that is also the fallback for anyone the app cannot place.
 */
export interface Skyline {
  id: string;
  label: string;
}

export const BIG_SKY: Skyline = { id: "big-sky", label: "Big Sky, Montana" };

/** D4 default: always Big Sky. D5 replaces the resolution, not the interface. */
export function resolveSkyline(_cityKey: string | null): Skyline {
  void _cityKey; // consumed by D5's city-keyed resolution
  return BIG_SKY;
}
