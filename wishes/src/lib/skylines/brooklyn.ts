import type { Landmarks } from "./types";

/**
 * Brownstone Brooklyn, looking east along a Park Slope / Fort Greene block:
 * the rowhouse street-wall is the subject — eight attached houses on a
 * repeating module, their cornices, chimneys and stoops setting the rhythm,
 * two rooftop water towers interrupting it — with Downtown Brooklyn far
 * behind on the horizon: the Williamsburgh Savings Bank Tower's clock and
 * cap, small and distant, and Barclays Center's roof crescent lower still.
 *
 * Deliberately rowhouse-dominant so it cannot be confused with the North
 * Flatbush view (arena-dominant, street-level) or Manhattan (a wall of
 * spires): the tallest stroke here is a distant clock tower behind
 * 20-unit houses. Per the Skyline Reference Book (art_2xDZBFMN).
 */
export const BROOKLYN_BROWNSTONE: Landmarks = {
  paths: [
    // The brownstone row: eight attached houses on a 45-unit module — each
    // a cornice lip stepping out over a shallow roofline, alternating a
    // step taller and a step lower down the block, the mass running from
    // the cornice line to the areaway line. The repetition IS the read.
    {
      d: "M0 94 V78 H4 V82 H45 V80 H49 V84 H90 V78 H94 V82 H135 V80 H139 V84 H180 V78 H184 V82 H225 V80 H229 V84 H270 V78 H274 V82 H315 V80 H319 V84 H360 V94 Z",
    },
    // Chimneys: three ticks rising from the rooflines, spaced down the row.
    { d: "M60 82 V74 H64 V82 Z" },
    { d: "M195 82 V72 H199 V82 Z" },
    { d: "M285 84 V76 H289 V84 Z" },
    // Water towers: the classic rooftop interrupters — one mid-left, one
    // right, different heights, each a cylinder and cone on short legs.
    { d: "M106 72 V64 L110 58 L114 64 V72 H113 V82 H111 V72 H109 V82 H107 V72 Z" },
    { d: "M297 72 V60 L301 52 L305 60 V72 H304 V84 H302 V72 H300 V84 H298 V72 Z" },
    // The stoops: a bump breaking the base line at every entrance, one per
    // house, stepping down from the areaway to the sidewalk — the repeated
    // tooth that makes the row read as brownstones and not an office park.
    {
      d: "M18 92 H30 V100 H18 Z M63 92 H75 V100 H63 Z M108 92 H120 V100 H108 Z M153 92 H165 V100 H153 Z M198 92 H210 V100 H198 Z M243 92 H255 V100 H243 Z M288 92 H300 V100 H288 Z M333 92 H345 V100 H333 Z",
    },
    // The Williamsburgh Savings Bank Tower on the horizon: the beveled
    // shaft, the clock chamber (gold face, like its Flatbush-view sibling)
    // and the steep cap — small and distant, echoing the other Brooklyn
    // view so the pair rhyme as siblings.
    { d: "M402 100 V60 L406 54 H414 L418 60 V100 Z" },
    { d: "M404 54 V44 H416 V54 Z" },
    { d: "M402 44 L410 34 L418 44 Z" },
    {
      d: "M407.5 49 A2.5 2.5 0 1 1 412.5 49 A2.5 2.5 0 1 1 407.5 49",
      fill: "var(--gold)",
    },
    // Barclays Center far off: the roof crescent only — a shallow faceted
    // arc breaking the horizon, no oculus at this distance.
    {
      d: "M430 100 V84 L450 81 L470 79 L490 78 L510 78 L530 79 L550 81 L560 82 V100 Z",
    },
  ],
};
