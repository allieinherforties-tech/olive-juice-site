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
import { CINCINNATI } from "./skylines/cincinnati";
import { PITTSBURGH } from "./skylines/pittsburgh";
import { HUNTSVILLE } from "./skylines/huntsville";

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
    label: "North Flatbush",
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
  // Cincinnati, Pittsburgh, and Huntsville (Allie, Dec 21): the hometown
  // icons — the Roebling Bridge's towers and catenary, PPG Place's spiky
  // gothic crowns with US Steel's drum, and Rocket City's standing Saturn V.
  {
    id: "us-cincinnati",
    label: "Cincinnati",
    silhouette: [],
    landmarks: CINCINNATI,
  },
  {
    id: "us-pittsburgh",
    label: "Pittsburgh",
    silhouette: [],
    landmarks: PITTSBURGH,
  },
  {
    id: "us-huntsville",
    label: "Huntsville, Alabama",
    silhouette: [],
    landmarks: HUNTSVILLE,
  },
  // The bar cities: unchanged catalog rows, plain-bar treatment. Boston,
  // Seattle, Denver and Austin left the picker (Allie's Dec 20 copy pass);
  // their keys resolve to Big Sky like any other uncovered city.
  {
    id: "us-chicago",
    label: "Chicago",
    silhouette: [0.3, 0.42, 0.36, 0.55, 0.9, 0.78, 0.62, 0.44, 0.5, 0.26],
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

/** The jar keep-out, in percent of the window's sky (punch list item 5,
 *  art_mJyTF30R). The jar is a fixed 184px-wide glass standing on the sill;
 *  measured across the 320–844px width range its box is always centered and
 *  its top edge sits 250px above the sky's floor (border, plank and row
 *  margin fold into one constant). Two facts make these percentages valid at
 *  every viewport: --window-h is floored at 390px in WindowsillScene (with
 *  H ≥ 390 the jar's top edge never rises above 30% of the sky, glyph
 *  included) and the sky's width only shrinks from 294px up (the narrowest
 *  window, at a 320px viewport, is where the jar's columns are widest).
 *  A star is sky-safe when it rides above the jar, or in the side bands the
 *  184px column never reaches — glyph box (~17px) included in both bounds.
 *  Changing the jar or the sill stack means re-measuring these three. */
const JAR_SAFE_TOP_PCT = 30;
const JAR_CLEAR_LEFT_PCT = 12.5;
const JAR_CLEAR_RIGHT_PCT = 82;

/** The rescued band's spread: the plastic number, unrelated to the Lehmer
 *  draws — rescued stars scatter down the safe band instead of stacking on
 *  its edge. Keyed by the star's index, never the count, so star i's home
 *  does not move when star i+1 lands. */
const RESCUE_SPREAD = 0.7548776662;

function frac(x: number): number {
  return x - Math.floor(x);
}

/**
 * Deterministic star positions for a burned count, spread across the sky.
 * Seeded by the city key so each view has its own arrangement. Shared by
 * the scene's rendered field and the burn overlay's landing spot: the LCG
 * generates sequentially, so the last position of a `count + 1` run is
 * exactly the star the scene renders after the next burn — the overlay's
 * star and the scene's star are the same point, no pop on hand-off.
 *
 * Keep-out (punch list item 5): the Lehmer stream and the raw draws are
 * untouched — the constraint is applied per star, after its draw. A star
 * the raw field would have dropped onto the jar's glass keeps its
 * horizontal place but is lifted into the always-clear band above the
 * jar's silhouette; the rest land exactly where the raw field put them.
 * Every term is a pure function of (count, seed) — no viewport, no
 * randomness — so every viewer on the same night sees the same sky, and
 * each star's home is independent of how many stars came after it.
 */
export function starPositions(
  count: number,
  seed: number,
): { left: string; top: string }[] {
  // Lehmer LCG: same count + seed, same sky — no hydration surprises.
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => {
    const left = 8 + next() * 84;
    const top = 10 + next() * 62;
    const clearOfJar =
      top < JAR_SAFE_TOP_PCT ||
      left <= JAR_CLEAR_LEFT_PCT ||
      left >= JAR_CLEAR_RIGHT_PCT;
    // Rescued: keep the star's horizontal identity, lift it into the band
    // above the jar's top edge, spread by index so rescued stars do not
    // stack on one line.
    const safeTop = clearOfJar
      ? top
      : 10 + frac((i + 0.5) * RESCUE_SPREAD) * (JAR_SAFE_TOP_PCT - 10 - 1);
    return {
      left: `${left.toFixed(2)}%`,
      top: `${safeTop.toFixed(2)}%`,
    };
  });
}

/** How many proto-stars the rest-state field carries. Enough to read as a
 *  night sky, never so many it reads as a star chart. */
export const PROTO_STAR_COUNT = 44;

/**
 * The rest-state sky's proto-stars (Allie, Dec 20: "there should be dots
 * in the sky but not fully-formed stars. it should be clear that it's a
 * sky"): a faint dot field behind the formed stars, so a night with no
 * stars lived yet still reads as a night sky. Each dot carries its own
 * size and opacity — proto-stars, never formed glyphs.
 *
 * The same Lehmer stream discipline as starPositions: seeded by the city
 * key, no randomness, no hydration drift — and the same jar keep-out,
 * applied per dot after its draw (PR #71's rule holds for dots too: the
 * field never dusts the jar's glass).
 */
export function protoStarPositions(
  seed: number,
  count: number = PROTO_STAR_COUNT,
): { left: string; top: string; size: number; opacity: number }[] {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => {
    const left = 8 + next() * 84;
    const top = 10 + next() * 62;
    const clearOfJar =
      top < JAR_SAFE_TOP_PCT ||
      left <= JAR_CLEAR_LEFT_PCT ||
      left >= JAR_CLEAR_RIGHT_PCT;
    const safeTop = clearOfJar
      ? top
      : 10 + frac((i + 0.5) * RESCUE_SPREAD) * (JAR_SAFE_TOP_PCT - 10 - 1);
    return {
      left: `${left.toFixed(2)}%`,
      top: `${safeTop.toFixed(2)}%`,
      // Half-pixel steps keep the sizes honest as inline px strings.
      size: 1 + Math.round(next() * 2) / 2, // 1, 1.5 or 2 px
      // Faint by construction: a proto-star is a hint of light, never a
      // formed star — capped well below the formed stars' full gold.
      opacity: 0.2 + next() * 0.35,
    };
  });
}
