import { describe, expect, it } from "vitest";
import type { Landmarks } from "@/lib/skylines";
import {
  LANDMARKS,
  landmarksFor,
} from "@/lib/skylines";
import { LANDMARK_VIEWBOX } from "@/lib/skylines/types";
import { SKYLINES, resolveSkyline } from "@/lib/skyline";

/**
 * The OD-3 landmark catalog: hand-authored path data for the eleven views,
 * registered by catalog id and rendered as an SVG layer by the scene.
 */

/** Every catalog id that must carry a landmark view (the eleven OD-3 rows
 *  plus the Catskills and San Francisco views Allie added Dec 19, the
 *  Cincinnati, Pittsburgh and Huntsville views Allie added Dec 21, and the
 *  Brownstone Brooklyn view from the Dec 21 design pass). */
const LANDMARK_CATALOG_IDS = [
  "us-new-york",
  "us-new-york-brooklyn",
  "us-new-york-brownstone",
  "us-los-angeles",
  "se-stockholm",
  "us-atlanta",
  "us-madison",
  "us-houston",
  "us-sacramento",
  "au-adelaide",
  "us-sarasota",
  "us-wayland",
  "us-catskills",
  "us-san-francisco",
  "us-cincinnati",
  "us-pittsburgh",
  "us-huntsville",
] as const;

/** The bar city: the one real resolved key that keeps the plain-bar
 *  treatment (Boston/Seattle/Denver/Austin left the picker in the Dec 20
 *  copy pass). */
const BAR_CATALOG_IDS = ["us-chicago"] as const;

describe("landmark registry", () => {
  it("registers all seventeen landmark views", () => {
    for (const id of LANDMARK_CATALOG_IDS) {
      const landmarks = landmarksFor(id);
      expect(landmarks, `missing landmark file for ${id}`).toBeDefined();
      expect(landmarks!.paths.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("exposes no landmark for the bar cities or unknown keys", () => {
    for (const id of BAR_CATALOG_IDS) {
      expect(landmarksFor(id)).toBeUndefined();
    }
    expect(landmarksFor("us-nowhere")).toBeUndefined();
  });

  it("keeps every path inside the shared 560×100 viewBox", () => {
    // A rough tokenizer: M/L/Q/C/A/V/H numbers and arc scalars — any
    // coordinate pair outside the viewBox would distort the slice crop.
    const coords = (d: string): number[] =>
      (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    for (const [id, landmarks] of Object.entries(LANDMARKS)) {
      for (const path of landmarks.paths) {
        const numbers = coords(path.d);
        for (const n of numbers) {
          expect(
            n,
            `${id} path "${path.d.slice(0, 24)}…" coordinate ${n} outside viewBox`,
          ).toBeGreaterThanOrEqual(-20);
          expect(n).toBeLessThanOrEqual(LANDMARK_VIEWBOX.width + 20);
        }
      }
    }
  });

  it("marks stroke paths only for cables, hangers, and bridges", () => {
    // Filled paths are the mass; stroke paths are lines. Both kinds must
    // exist in the bridge views, and only there.
    for (const id of ["us-new-york-brooklyn", "us-sacramento", "us-san-francisco"]) {
      const landmarks = landmarksFor(id)!;
      expect(landmarks.paths.some((p) => p.stroke)).toBe(true);
      expect(landmarks.paths.some((p) => !p.stroke)).toBe(true);
    }
    for (const id of ["us-new-york", "us-madison", "us-wayland", "us-catskills", "us-new-york-brownstone"]) {
      expect(landmarksFor(id)!.paths.some((p) => p.stroke)).toBe(false);
    }
  });

  it("keeps the Catskills' village lights on the gold token, the mass on sky-deep", () => {
    // Allie's rustic view: the only fill override in the catalog — the
    // hint of village lights shares the stars' own token.
    const catskills = landmarksFor("us-catskills")!;
    const fills = catskills.paths.map((p) => p.fill ?? "var(--sky-deep)");
    expect(fills.some((f) => f === "var(--gold)")).toBe(true);
    expect(fills.every((f) => f === "var(--gold)")).toBe(false);
    // Every other landmark view rides the default fill only.
    for (const id of ["us-new-york", "us-wayland", "us-san-francisco"]) {
      expect(landmarksFor(id)!.paths.every((p) => p.fill === undefined)).toBe(true);
    }
  });
});

describe("skyline catalog integration", () => {
  it("wires the sixteen landmark views into catalog rows", () => {
    for (const id of LANDMARK_CATALOG_IDS) {
      const row = SKYLINES.find((s) => s.id === id);
      expect(row, `catalog row missing for ${id}`).toBeDefined();
      expect(row!.landmarks).toBeDefined();
      // Landmark rows carry no bars: the SVG layer replaces them.
      expect(row!.silhouette).toEqual([]);
    }
  });

  it("leaves the remaining bar city as a plain-bar row", () => {
    for (const id of BAR_CATALOG_IDS) {
      const row = SKYLINES.find((s) => s.id === id);
      expect(row).toBeDefined();
      expect(row!.landmarks).toBeUndefined();
      expect(row!.silhouette.length).toBeGreaterThan(0);
    }
  });

  it("keeps Big Sky wide open — no bars, no landmarks", () => {
    const bigSky = SKYLINES.find((s) => s.id === "big-sky")!;
    expect(bigSky.silhouette).toEqual([]);
    expect(bigSky.landmarks).toBeUndefined();
  });

  it("labels the Brooklyn variant per the Dec 20 copy pass", () => {
    const row = SKYLINES.find((s) => s.id === "us-new-york-brooklyn")!;
    expect(row.label).toBe("North Flatbush");
  });

  it("keeps Boston, Seattle, Denver, and Austin out of the picker (Dec 20 copy pass)", () => {
    // Removed as options — their keys resolve to Big Sky like any other
    // uncovered city.
    for (const id of ["us-boston", "us-seattle", "us-denver", "us-austin"]) {
      expect(SKYLINES.some((s) => s.id === id)).toBe(false);
      expect(resolveSkyline(id).id).toBe("big-sky");
    }
  });
});

describe("pairwise distinctness — no two skylines read as the same", () => {
  // Allie's ask (Dec 21 design pass): "make sure that no 2 skylines could
  // be considered the same." The assertion is structural, not by eye: each
  // view is rasterized to a coarse occupancy grid over the shared 560×100
  // viewBox (56×20 cells, a 10×5-unit cell each — finer than the ~200px
  // render resolves), and every pair must differ in enough cells that the
  // two silhouettes cannot be mistaken for one another.

  /** The polygon of one absolute-path subpath (M/L/H/V/Q/C/A endpoints,
   *  Q/C control points included so a curve's bulge counts). */
  const subpaths = (d: string): [number, number][][] => {
    const subs: [number, number][][] = [];
    let cur: [number, number][] = [];
    let x = 0;
    let y = 0;
    for (const m of d.matchAll(/([MLHVQCAZ])([^MLHVQCAZ]*)/g)) {
      const cmd = m[1];
      const n = (m[2].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      let i = 0;
      if (cmd === "M" || cmd === "L") {
        if (cmd === "M" && cur.length > 0) {
          subs.push(cur);
          cur = [];
        }
        for (; i + 1 < n.length; i += 2) {
          x = n[i];
          y = n[i + 1];
          cur.push([x, y]);
        }
      } else if (cmd === "H") {
        for (; i < n.length; i++) {
          x = n[i];
          cur.push([x, y]);
        }
      } else if (cmd === "V") {
        for (; i < n.length; i++) {
          y = n[i];
          cur.push([x, y]);
        }
      } else if (cmd === "Q") {
        for (; i + 3 < n.length; i += 4) {
          cur.push([n[i], n[i + 1]]);
          x = n[i + 2];
          y = n[i + 3];
          cur.push([x, y]);
        }
      } else if (cmd === "C") {
        for (; i + 5 < n.length; i += 6) {
          cur.push([n[i], n[i + 1]]);
          cur.push([n[i + 2], n[i + 3]]);
          x = n[i + 4];
          y = n[i + 5];
          cur.push([x, y]);
        }
      } else if (cmd === "A") {
        for (; i + 6 < n.length; i += 7) {
          x = n[i + 5];
          y = n[i + 6];
          cur.push([x, y]);
        }
      } else if (cmd === "Z" && cur.length > 0) {
        subs.push(cur);
        cur = [];
      }
    }
    if (cur.length > 0) subs.push(cur);
    return subs;
  };

  /** Ray-cast point-in-polygon over one closed subpath. */
  const inPoly = (px: number, py: number, poly: [number, number][]): boolean => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const yi = poly[i][1];
      const yj = poly[j][1];
      if (
        yi > py !== yj > py &&
        px < ((poly[j][0] - poly[i][0]) * (py - yi)) / (yj - yi) + poly[i][0]
      ) {
        inside = !inside;
      }
    }
    return inside;
  };

  const COLS = 56;
  const ROWS = 20;
  const CELLS = COLS * ROWS;

  /** The view's occupancy grid: cell centers sampled against the union of
   *  the view's subpath polygons. */
  const grid = (landmarks: Landmarks): boolean[] => {
    const polys = landmarks.paths.flatMap((p) => subpaths(p.d));
    const cells: boolean[] = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const px = ((col + 0.5) * LANDMARK_VIEWBOX.width) / COLS;
        const py = ((row + 0.5) * LANDMARK_VIEWBOX.height) / ROWS;
        cells.push(polys.some((poly) => inPoly(px, py, poly)));
      }
    }
    return cells;
  };

  const grids = new Map(
    LANDMARK_CATALOG_IDS.map((id) => [id, grid(landmarksFor(id)!)]),
  );

  it("keeps every pair of silhouettes structurally apart", () => {
    // Threshold with margin under the observed minimum pair (123 differing
    // cells, us-new-york-brooklyn vs us-madison, Dec 21 pass): a view
    // rewritten into a near-copy of another now fails here, not in review.
    const MIN_DIFFERING_CELLS = 80;
    for (let i = 0; i < LANDMARK_CATALOG_IDS.length; i++) {
      for (let j = i + 1; j < LANDMARK_CATALOG_IDS.length; j++) {
        const a = LANDMARK_CATALOG_IDS[i];
        const b = LANDMARK_CATALOG_IDS[j];
        let differing = 0;
        const ga = grids.get(a)!;
        const gb = grids.get(b)!;
        for (let k = 0; k < CELLS; k++) if (ga[k] !== gb[k]) differing++;
        expect(
          differing,
          `${a} and ${b} silhouettes agree in ${CELLS - differing}/${CELLS} cells`,
        ).toBeGreaterThanOrEqual(MIN_DIFFERING_CELLS);
      }
    }
  });

  it("draws no view with another view's path", () => {
    // The cheap half of the guarantee: no path `d` string may appear in
    // two views — a copied landmark cannot read as a different city.
    const owner = new Map<string, string>();
    for (const id of LANDMARK_CATALOG_IDS) {
      for (const path of landmarksFor(id)!.paths) {
        expect(
          owner.has(path.d),
          `${id} reuses ${owner.get(path.d)}'s path "${path.d.slice(0, 24)}…"`,
        ).toBe(false);
        owner.set(path.d, id);
      }
    }
  });
});

