/**
 * Skyline personalization (spec D5). A coarse city key — resolved once from
 * IP-derived geo headers at signup, corrected through the one-tap picker —
 * keys the star field and the skyline silhouette in the windowsill scene.
 *
 * Privacy shape (spec invariant): the raw IP never enters this module or the
 * database. On Vercel the edge resolves the requester's IP into
 * `x-vercel-ip-*` headers server-side; the app reads only those, and the only
 * value that persists is the coarse city key (the schema has no IP column —
 * tests/skyline.test.ts asserts it).
 */

import { LANDMARKS, type Landmarks } from "./skylines";
import { CATSKILLS } from "./skylines/catskills";
import { SAN_FRANCISCO } from "./skylines/san-francisco";

export interface Skyline {
  id: string;
  label: string;
  /**
   * Building-silhouette heights (0–1 of the window height), left to right.
   * Empty for Big Sky: the fallback is the wide-open dark-sky view.
   */
  silhouette: readonly number[];
  /**
   * Hand-authored landmark paths (OD-3) for the cities the bars cannot
   * draw — an Empire State spire, a capitol dome, bridge cables. Rendered
   * as an SVG layer in the window; when present it replaces the bars.
   * Looked up by this row's id in src/lib/skylines/. Absent for the bar
   * cities and Big Sky, which keep the plain-bar treatment unchanged.
   */
  landmarks?: Landmarks;
}

export const BIG_SKY: Skyline = {
  id: "big-sky",
  label: "Big Sky, Montana",
  silhouette: [],
  landmarks: undefined,
};

/**
 * The picker's options. City keys follow the `country-city` shape the geo
 * resolver produces (e.g. "us-new-york"), so a resolved key matches a catalog
 * entry when we have a view for it. Unknown cities fall back to Big Sky —
 * the resolution to add later is a new catalog row, not new logic.
 */
export const SKYLINES: readonly Skyline[] = [
  BIG_SKY,
  // OD-3 landmark views (replacing the bars for the three existing rows;
  // the rest are new). Pickers label the Brooklyn variant as the view it
  // is — one city key can't carry two silhouettes.
  {
    id: "us-new-york",
    label: "New York City",
    silhouette: [],
    landmarks: LANDMARKS["us-new-york"],
  },
  {
    id: "us-new-york-brooklyn",
    label: "New York from North Brooklyn (Manhattan Bridge)",
    silhouette: [],
    landmarks: LANDMARKS["us-new-york-brooklyn"],
  },
  {
    id: "us-los-angeles",
    label: "Los Angeles",
    silhouette: [],
    landmarks: LANDMARKS["us-los-angeles"],
  },
  {
    id: "se-stockholm",
    label: "Stockholm",
    silhouette: [],
    landmarks: LANDMARKS["se-stockholm"],
  },
  {
    id: "us-atlanta",
    label: "Atlanta",
    silhouette: [],
    landmarks: LANDMARKS["us-atlanta"],
  },
  {
    id: "us-madison",
    label: "Madison, Wisconsin",
    silhouette: [],
    landmarks: LANDMARKS["us-madison"],
  },
  {
    id: "us-houston",
    label: "Houston",
    silhouette: [],
    landmarks: LANDMARKS["us-houston"],
  },
  {
    id: "us-sacramento",
    label: "Sacramento",
    silhouette: [],
    landmarks: LANDMARKS["us-sacramento"],
  },
  {
    id: "au-adelaide",
    label: "Adelaide",
    silhouette: [],
    landmarks: LANDMARKS["au-adelaide"],
  },
  {
    id: "us-sarasota",
    label: "Sarasota",
    silhouette: [],
    landmarks: LANDMARKS["us-sarasota"],
  },
  {
    id: "us-wayland",
    label: "Wayland, Massachusetts",
    silhouette: [],
    landmarks: LANDMARKS["us-wayland"],
  },
  // The Catskills (Allie, Dec 19): the rustic mountain view — layered
  // ridges, scattered pines, a hint of village lights. The canonical row;
  // the region's villages key to it through REGION_VIEWS below.
  {
    id: "us-catskills",
    label: "The Catskills, New York",
    silhouette: [],
    landmarks: CATSKILLS,
  },
  // San Francisco (Allie, Dec 19): the hills and their towers — Sutro
  // Tower, the Transamerica pyramid, Coit Tower, the Bay Bridge. The
  // city's own key upgrades from the plain bars to the landmark view;
  // Bay Area locales key to it through REGION_VIEWS below.
  {
    id: "us-san-francisco",
    label: "San Francisco",
    silhouette: [],
    landmarks: SAN_FRANCISCO,
  },
  // The bar cities: unchanged catalog rows, plain-bar treatment.
  {
    id: "us-chicago",
    label: "Chicago",
    silhouette: [0.3, 0.42, 0.36, 0.55, 0.9, 0.78, 0.62, 0.44, 0.5, 0.26],
  },
  {
    id: "us-boston",
    label: "Boston",
    silhouette: [0.2, 0.32, 0.28, 0.4, 0.36, 0.48, 0.34, 0.26, 0.3],
  },
  {
    id: "us-seattle",
    label: "Seattle",
    silhouette: [0.26, 0.4, 0.34, 0.52, 0.96, 0.6, 0.42, 0.38, 0.28],
  },
  {
    id: "us-denver",
    label: "Denver",
    silhouette: [0.18, 0.3, 0.42, 0.36, 0.55, 0.34, 0.28, 0.22, 0.32],
  },
  {
    id: "us-austin",
    label: "Austin",
    silhouette: [0.16, 0.28, 0.24, 0.38, 0.58, 0.4, 0.3, 0.24, 0.18],
  },
];

/** A region view: one skyline shared by many city keys. The geo resolver
 *  emits one key per city ("us-woodstock"), never a region — so locales
 *  that share a view are listed here explicitly, in the `country-city`
 *  slug shape the resolver produces. */
interface RegionView {
  /** The canonical catalog row the locales resolve to. */
  viewId: string;
  /** The city keys that ride this view, canonical row included. */
  locales: readonly string[];
}

/** The Catskills region (Allie, Dec 19): the villages of the western
 *  Catskills and the Hudson Valley rim — the NY 124xx–128xx zip band —
 *  plus the region's own canonical key. */
const CATSKILLS_REGION: RegionView = {
  viewId: "us-catskills",
  locales: [
    "us-catskills",
    "us-woodstock",
    "us-bearsville",
    "us-phoenicia",
    "us-shandaken",
    "us-big-indian",
    "us-pine-hill",
    "us-fleischmanns",
    "us-margaretville",
    "us-andes",
    "us-roxbury",
    "us-hobart",
    "us-stamford",
    "us-prattsville",
    "us-grand-gorge",
    "us-tannersville",
    "us-hunter",
    "us-windham",
    "us-catskill-village",
    "us-saugerties",
    "us-kingston",
    "us-hurley",
    "us-stone-ridge",
    "us-new-paltz",
    "us-rhinebeck",
    "us-delhi",
    "us-oneonta",
    "us-cooperstown",
    "us-lake-placid",
    "us-saranac-lake",
  ],
};

/** The San Francisco Bay Area (Allie, Dec 19): the city itself plus the
 *  bay-shore and peninsula locales that share its view. */
const SAN_FRANCISCO_REGION: RegionView = {
  viewId: "us-san-francisco",
  locales: [
    "us-san-francisco",
    "us-daly-city",
    "us-oakland",
    "us-berkeley",
    "us-alameda",
    "us-richmond",
    "us-sausalito",
    "us-mill-valley",
    "us-san-rafael",
    "us-san-mateo",
    "us-palo-alto",
    "us-mountain-view",
    "us-sunnyvale",
    "us-san-jose",
    "us-santa-clara",
  ],
};

const REGION_VIEWS: readonly RegionView[] = [CATSKILLS_REGION, SAN_FRANCISCO_REGION];

/** Catalog lookup. Exact catalog ids match first; then a region view's
 *  locales (many villages, one mountain view); anything else — including
 *  no key at all — gets Big Sky. */
export function resolveSkyline(cityKey: string | null | undefined): Skyline {
  if (!cityKey) return BIG_SKY;
  const exact = SKYLINES.find((s) => s.id === cityKey);
  if (exact) return exact;
  const region = REGION_VIEWS.find((r) => r.locales.includes(cityKey));
  if (region) return SKYLINES.find((s) => s.id === region.viewId) ?? BIG_SKY;
  return BIG_SKY;
}

/** IP-derived geo headers as Vercel sets them (edge-resolved from the IP). */
export interface GeoHeaders {
  /** `x-vercel-ip-city`, URL-encoded by the edge. */
  city?: string | null;
  /** `x-vercel-ip-country` (ISO 3166-1 alpha-2). */
  country?: string | null;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics so keys stay ASCII
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * The coarse city key from the edge's geo headers — "us-new-york" shape.
 * Either header missing (local dev, unknown IP) resolves to Big Sky.
 */
export function cityKeyFromGeo({ city, country }: GeoHeaders): string {
  if (!city || !country) return BIG_SKY.id;
  return `${slug(country)}-${slug(decodeURIComponent(city))}`;
}

/**
 * The provider seam for a lookup that starts from the raw IP (none ships in
 * this build — Vercel's edge already did the IP work). The lookup callback
 * receives the IP for resolution only: implementations must not store or log
 * it, and a miss resolves to Big Sky.
 */
export type IpCityLookup = (ip: string) => string | null;

export function cityKeyForIp(
  ip: string | null | undefined,
  lookup: IpCityLookup,
): string {
  if (!ip) return BIG_SKY.id;
  return lookup(ip) ?? BIG_SKY.id;
}

/** Deterministic seed for the star field, derived from the city key. */
export function starSeed(cityKey: string | null | undefined): number {
  const s = cityKey ?? BIG_SKY.id;
  let hash = 7;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) % 2147483647;
  }
  return hash;
}

/** Deterministic star positions for a burned count, spread across the sky.
 *  Seeded by the city key so each view has its own arrangement. Shared by
 *  the scene's rendered field and the burn overlay's landing spot: the LCG
 *  generates sequentially, so the last position of a `count + 1` run is
 *  exactly the star the scene renders after the next burn — the overlay's
 *  star and the scene's star are the same point, no pop on hand-off. */
export function starPositions(
  count: number,
  seed: number,
): { left: string; top: string }[] {
  // Lehmer LCG: same count + seed, same sky — no hydration surprises.
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({
    left: `${(8 + next() * 84).toFixed(2)}%`,
    top: `${(10 + next() * 62).toFixed(2)}%`,
  }));
}
