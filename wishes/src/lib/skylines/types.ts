/**
 * Landmark skyline data (OD-3): hand-authored SVG path data per city view,
 * drawn in a shared 560×100 viewBox — the same proportions as the window's
 * max width, so x coordinates read 1:1 and y reads as % of the strip.
 *
 * Every path is decorative: the window renders them filled with the
 * --sky-deep token inside an aria-hidden layer (the scene's `role="img"`
 * label carries the meaning). A `stroke` path is a line (bridge cables,
 * hangers) rendered as a stroked curve, not a filled shape.
 */

export interface LandmarkPath {
  /** SVG path `d` data, in the 560×100 landmark viewBox. */
  d: string;
  /** Render as a stroked line instead of a filled shape (cables). */
  stroke?: boolean;
  /** Fill token override for filled paths — defaults to --sky-deep.
   *  The Catskills' village lights use --gold, the stars' own token. */
  fill?: string;
}

export interface Landmarks {
  paths: readonly LandmarkPath[];
}

/** The shared drawing space for every landmark file. */
export const LANDMARK_VIEWBOX = { width: 560, height: 100 } as const;
