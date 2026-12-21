import type { Landmarks } from "./types";

/**
 * Cincinnati: the John A. Roebling Suspension Bridge over the Ohio —
 * the 1866 span that taught Brooklyn its own bridge — with the downtown
 * skyline rising behind it. Two stone towers with their double arcades,
 * the main catenary sweeping between them and dropping to the anchorages,
 * a second deck line suspended beneath.
 */
export const CINCINNATI: Landmarks = {
  paths: [
    // Downtown rising behind the river's far bank — Carew Tower's tapered
    // shoulders and Great American Tower's plain shaft among the field.
    {
      d: "M0 100 V78 H30 V70 H58 V62 H74 V54 L80 44 L86 54 H104 V62 H126 V56 H150 V64 H178 V70 H206 V78 H232 V100 Z",
    },
    // Great American Tower at Queen City Square: the plain shaft east of
    // Carew.
    { d: "M236 100 V34 H252 V100 Z" },
    // Carew Tower: the Art Deco crown's setback steps.
    {
      d: "M262 100 V44 H272 V38 H280 V32 H292 V26 H300 V20 H312 V100 Z",
    },
    // The river's near bank — Newport on this side, low along the bottom.
    { d: "M0 92 H560 V100 H0 Z" },
    // The Roebling's west anchorage: the stone block the cable dives into.
    { d: "M36 92 V74 H58 V92 Z" },
    // The east anchorage.
    { d: "M474 92 V74 H496 V92 Z" },
    // The west tower: the stone pylon with its double arcade — two
    // round-headed openings per face, the tower's signature.
    {
      d: "M150 92 V30 H143 L158 20 L173 30 H166 V92 Z",
    },
    // The tower's stone cornice with its small pediment above.
    { d: "M139 30 H177 V26 H139 Z" },
    { d: "M149 26 H167 L158 19 Z" },
    // The east tower, matching.
    {
      d: "M366 92 V30 H359 L374 20 L389 30 H382 V92 Z",
    },
    { d: "M355 30 H393 V26 H355 Z" },
    { d: "M365 26 H383 L374 19 Z" },
    // The deck between the anchorages, passing through both towers.
    { d: "M58 80 H474 V86 H58 Z" },
    // The main catenary: the sweep between the tower tops, diving to the
    // anchorages (a stroked line, like the other bridges).
    {
      d: "M58 74 Q 104 62 150 44 M166 44 Q 260 78 358 44 M374 44 Q 424 62 474 74",
      stroke: true,
    },
    // The suspended deck's hangers, dropping from the cable to the deck.
    {
      d: "M166 48 V80 M186 50 V80 M206 54 V80 M226 60 V80 M246 66 V80 M266 70 V80 M286 72 V80 M306 72 V80 M326 70 V80 M346 66 V80 M358 60 V80",
      stroke: true,
    },
  ],
};
