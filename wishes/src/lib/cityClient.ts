import { BIG_SKY } from "./skyline";

/**
 * Client-side city resolution at signup (spec D5): ask the server for the
 * coarse city key. A failure never blocks the ritual — the Big Sky fallback
 * applies and the correction picker is always one tap away.
 */
export async function fetchCityKey(signal?: AbortSignal): Promise<string> {
  try {
    const res = await fetch("/api/city", { signal });
    if (!res.ok) {
      console.error(`City resolution failed (HTTP ${res.status}); using Big Sky`);
      return BIG_SKY.id;
    }
    const data = (await res.json()) as { cityKey?: unknown };
    return typeof data.cityKey === "string" && data.cityKey
      ? data.cityKey
      : BIG_SKY.id;
  } catch (error) {
    console.error("City resolution failed; using Big Sky", error);
    return BIG_SKY.id;
  }
}
