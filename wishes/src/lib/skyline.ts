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

/** The jar keep-out, in percent of the sky (punch list item 5,
 *  art_mJyTF30R; re-measured Dec 21 after Allie's walkthrough caught stars
 *  on the lid). The jar is a fixed 184px-wide glass on the sill — and it is
 *  TALL: its neck and knurled lid rise almost to the window's ceiling.
 *  Measured live at 1024×768 (sky 560×399.4): the glass top sits ~303px
 *  above the sky's floor and the lid's top ~351px — 12.8% of the sky below
 *  the ceiling, INSIDE the old 10–30% "safe band above the glass". At phone
 *  window heights (420px) the lid reaches ~15.8% down. So over the jar's
 *  columns no drawn height is safe — the old top-band exemption is what
 *  put stars on Allie's lid — and the safe anchor region is only the two
 *  side bands the 184px column never reaches, measured at the narrowest
 *  sky (294px at a 320px viewport) with the ~17px glyph box included:
 *  anchor left ≤ 12.5% or ≥ 82%, tops 10–72%. The jar is fixed-px, so its
 *  share of the sky only shrinks as the sky widens — these worst-case
 *  percentages hold at every viewport, which keeps this module
 *  viewport-free (pure (count, seed)). Changing the jar or the sill stack
 *  means re-measuring these two; tests/skyline.test.ts re-checks the
 *  geometry in px at 390 and 1024 viewport math. */
const JAR_CLEAR_LEFT_PCT = 12.5;
const JAR_CLEAR_RIGHT_PCT = 82;

/** The sky's draw region in percent — the same frame padding the raw
 *  draws always used. */
const SKY_LEFT_PCT = 8;
const SKY_RIGHT_PCT = 92;
const SKY_TOP_PCT = 10;
const SKY_BOTTOM_PCT = 72;

/**
 * Stratification (Allie, Dec 21: "stars clump on the right and pile into
 * the band above the jar"): the safe region is partitioned into a fixed
 * lattice of cells — LATTICE_ROWS bands of height across the side bands,
 * the right band wide enough for two anchor columns at the narrowest sky
 * (21 cells for at most 13 stars). Star i takes cell CELL_ORDER[i], one
 * star per cell, jittered within it: an even, blue-noise-ish field at
 * every count. Constants only — no seed, no viewport.
 */
const LATTICE_ROWS = 7;

interface Cell {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

const SAFE_CELLS: readonly Cell[] = Array.from(
  { length: LATTICE_ROWS },
  (_, row): Cell[] => {
    const band = SKY_BOTTOM_PCT - SKY_TOP_PCT;
    const v0 = SKY_TOP_PCT + (row * band) / LATTICE_ROWS;
    const v1 = SKY_TOP_PCT + ((row + 1) * band) / LATTICE_ROWS;
    const rightSplit = (JAR_CLEAR_RIGHT_PCT + SKY_RIGHT_PCT) / 2;
    return [
      { u0: SKY_LEFT_PCT, u1: JAR_CLEAR_LEFT_PCT, v0, v1 },
      { u0: JAR_CLEAR_RIGHT_PCT, u1: rightSplit, v0, v1 },
      { u0: rightSplit, u1: SKY_RIGHT_PCT, v0, v1 },
    ];
  },
).flat();

/** Visit order over the safe cells: star 0 anchors in the cell nearest the
 *  sky's middle, then each next cell is the one farthest from every cell
 *  already chosen (farthest-point sampling; ties keep the lower index).
 *  Every PREFIX of the order is spread as widely as the lattice allows, so
 *  a 3-star sky spans the sky instead of clustering in one corner. */
const CELL_ORDER: readonly number[] = (() => {
  const centers = SAFE_CELLS.map((c) => ({
    u: (c.u0 + c.u1) / 2,
    v: (c.v0 + c.v1) / 2,
  }));
  const dist2 = (a: { u: number; v: number }, b: { u: number; v: number }) =>
    (a.u - b.u) ** 2 + (a.v - b.v) ** 2;
  const mid = {
    u: (SKY_LEFT_PCT + SKY_RIGHT_PCT) / 2,
    v: (SKY_TOP_PCT + SKY_BOTTOM_PCT) / 2,
  };
  const remaining = new Set(centers.map((_, i) => i));
  const pickExtreme = (
    // argmin for the start anchor, argmax for the farthest-point step;
    // strict comparison keeps the lower index on ties.
    bestOf: (s: number, best: number) => boolean,
    score: (i: number) => number,
  ): number => {
    let best = -1;
    let bestScore = Infinity;
    for (const i of remaining) {
      const s = score(i);
      if (best < 0 || bestOf(s, bestScore)) {
        best = i;
        bestScore = s;
      }
    }
    if (best < 0) throw new Error("empty lattice");
    return best;
  };
  const order: number[] = [pickExtreme((s, b) => s < b, (i) => dist2(centers[i], mid))];
  remaining.delete(order[0]);
  while (remaining.size > 0) {
    // Farthest-point sampling: the cell MAXIMIZING its distance to the
    // nearest cell already chosen. (Minimizing here would be nearest-
    // neighbor chaining — it crawls one band before ever crossing the
    // sky, exactly the lopsided field this lattice exists to fix.)
    const farthest = pickExtreme(
      (s, b) => s > b,
      (i) => Math.min(...order.map((k) => dist2(centers[i], centers[k]))),
    );
    order.push(farthest);
    remaining.delete(farthest);
  }
  return order;
})();

/** The rescued band's spread: the plastic number — rescued anchors scatter
 *  down their band instead of stacking on its edge. Keyed by the anchor's
 *  index, never the count, so star i's home does not move when star i+1
 *  lands. */
const RESCUE_SPREAD = 0.7548776662;

function frac(x: number): number {
  return x - Math.floor(x);
}

/**
 * The rescue: a jar-bound anchor snaps SIDEWAYS into the nearer safe band,
 * spread down the band by its index. The old rescue lifted stars into the
 * 10–30% band above the glass — but the lid reaches into that band (see
 * the keep-out note), so lifting landed stars on the lid; sideways is the
 * only safe direction. Unreachable while every lattice cell is inside the
 * bands; kept as the fallback if the constants ever drift.
 */
function rescueLeft(left: number, i: number): number {
  const spread = frac((i + 0.5) * RESCUE_SPREAD);
  return left < (JAR_CLEAR_LEFT_PCT + JAR_CLEAR_RIGHT_PCT) / 2
    ? SKY_LEFT_PCT + spread * (JAR_CLEAR_LEFT_PCT - SKY_LEFT_PCT)
    : JAR_CLEAR_RIGHT_PCT + spread * (SKY_RIGHT_PCT - JAR_CLEAR_RIGHT_PCT);
}

/** The Lehmer LCG stream: seeded by the city key, drawn sequentially —
 *  draw k is a pure function of (k, seed). The same generator the raw
 *  scheme ran; the stratified mapping consumes it two draws per star. */
function lehmerStream(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * Deterministic star positions for a burned count, spread across the sky.
 * Seeded by the city key so each view has its own arrangement. Shared by
 * the scene's rendered field and the burn overlay's landing spot: star i's
 * position is a pure function of (i, seed), so the last position of a
 * `count + 1` run is exactly the star the scene renders after the next
 * burn — the overlay's star and the scene's star are the same point, no
 * pop on hand-off. tests/skyline.test.ts pins this prefix stability.
 *
 * Stratified placement (Allie, Dec 21: the raw draws clumped right and
 * piled above the jar): star i takes the CELL_ORDER[i]-th safe cell,
 * jittered inside it by its own two draws. Draw k of the Lehmer stream is
 * a pure function of (k, seed), so the field stays deterministic,
 * city-keyed and prefix-stable — no viewport, no randomness — while the
 * lattice evens it out. Every cell lies inside the jar keep-out's side
 * bands (comment above), so the field is jar-clear by construction; the
 * rescue below is a defensive fallback only.
 */
export function starPositions(
  count: number,
  seed: number,
): { left: string; top: string }[] {
  const next = lehmerStream(seed);
  return Array.from({ length: count }, (_, i) => {
    // Star i owns draws 2i and 2i+1 of the stream: its position never
    // depends on how many stars came before or after it.
    const ru = next();
    const rv = next();
    const cell = SAFE_CELLS[CELL_ORDER[i % CELL_ORDER.length]];
    // Jitter inside 20% margins of the cell: neighbors in adjacent cells
    // keep a minimum gap instead of touching along shared edges.
    const JITTER = 0.6;
    const left = cell.u0 + (cell.u1 - cell.u0) * (0.5 + (ru - 0.5) * JITTER);
    const top = cell.v0 + (cell.v1 - cell.v0) * (0.5 + (rv - 0.5) * JITTER);
    const clearOfJar =
      left <= JAR_CLEAR_LEFT_PCT || left >= JAR_CLEAR_RIGHT_PCT;
    const safeLeft = clearOfJar ? left : rescueLeft(left, i);
    return {
      left: `${safeLeft.toFixed(2)}%`,
      top: `${top.toFixed(2)}%`,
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
 * field never dusts the jar's glass — lid included, Dec 21). Dots keep the
 * raw draws (they are backdrop texture, not a counted field); a dot the
 * raw field dropped over the jar's columns is rescued sideways into the
 * nearer band, spread by index so rescued dots never stack on one line.
 */
export function protoStarPositions(
  seed: number,
  count: number = PROTO_STAR_COUNT,
): { left: string; top: string; size: number; opacity: number }[] {
  const next = lehmerStream(seed);
  return Array.from({ length: count }, (_, i) => {
    const left = 8 + next() * 84;
    const top = 10 + next() * 62;
    const clearOfJar =
      left <= JAR_CLEAR_LEFT_PCT || left >= JAR_CLEAR_RIGHT_PCT;
    const safeLeft = clearOfJar ? left : rescueLeft(left, i);
    return {
      left: `${safeLeft.toFixed(2)}%`,
      top: `${top.toFixed(2)}%`,
      // Half-pixel steps keep the sizes honest as inline px strings.
      size: 1 + Math.round(next() * 2) / 2, // 1, 1.5 or 2 px
      // Faint by construction: a proto-star is a hint of light, never a
      // formed star — capped well below the formed stars' full gold.
      opacity: 0.2 + next() * 0.35,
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
