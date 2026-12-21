import { describe, expect, it } from "vitest";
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
 *  plus the Catskills and San Francisco views Allie added Dec 19, and the
 *  Cincinnati, Pittsburgh and Huntsville views Allie added Dec 21). */
const LANDMARK_CATALOG_IDS = [
  "us-new-york",
  "us-new-york-brooklyn",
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
  it("registers all sixteen landmark views", () => {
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
    for (const id of ["us-new-york", "us-madison", "us-wayland", "us-catskills"]) {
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
