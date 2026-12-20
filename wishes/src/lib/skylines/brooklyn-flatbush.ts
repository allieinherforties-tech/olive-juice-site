import type { Landmarks } from "./types";

/**
 * North Flatbush Ave, looking north from the Atlantic Ave crossing: the
 * faceted steel shell of Barclays Center with its oculus split open at the
 * Flatbush/Atlantic corner, the Williamsburgh Savings Bank Tower's clock
 * and copper cap rising just behind it, the Atlantic Terminal LIRR shed to
 * the left, and the low Flatbush parapets — water towers and a subway
 * entrance pavilion between them.
 */
export const BROOKLYN_FLATBUSH: Landmarks = {
  paths: [
    // Left context: Flatbush Ave parapets and the Atlantic Terminal LIRR
    // shed mass (the tall block at x110–150), running into the arena.
    { d: "M0 100 V84 H24 V78 H70 V82 H110 V74 H160 V100 Z" },
    // Water tower on the terminal block.
    { d: "M114 75 V63 L119 56 L124 63 V75 Z" },
    // Williamsburgh Savings Bank Tower (1 Hanson Place): stepped base and
    // beveled shaft, the clock chamber, the steep copper cap and finial —
    // rising just past the arena's east corner, clear of the jar.
    {
      d: "M416 100 V55 H422 V30 H418 V18 H420 L430 7 L429.6 4 H430.4 L430 7 L440 18 H442 V30 H438 V55 H444 V100 Z",
    },
    // The clock — one of the tower's four faces, lit at night like the
    // Catskills' village lights (the gold token; a sky-deep stroke would
    // vanish against the tower's own fill).
    {
      d: "M427 24 A3 3 0 1 1 433 24 A3 3 0 1 1 427 24",
      fill: "var(--gold)",
    },
    // Barclays Center: the low, wide faceted shell. The roof sweeps up over
    // the arena in skewed facets with its sawtooth kicks, and splits open
    // at the Flatbush/Atlantic corner — the oculus notch at the left end.
    {
      d: "M160 100 V76 L164 74 L168 88 L196 88 L200 74 L218 70 L234 66 L258 63 L276 66 L292 64 L312 69 L330 66 L352 72 L374 70 L396 76 L408 74 V100 Z",
    },
    // The shell's rim arcing over the oculus.
    {
      d: "M160 76 Q180 60 200 74",
      stroke: true,
    },
    // Right parapets, with the subway entrance pavilion's notch.
    { d: "M406 100 V84 H436 V82 H480 V92 H510 V78 H536 V84 H560 V100 Z" },
    // Water tower on the right parapets.
    { d: "M540 86 V74 L545 67 L550 74 V86 Z" },
    // The arched subway entrance canopy, breaking the notch's skyline.
    { d: "M484 100 V93 Q497 66 510 93 V100 Z" },
  ],
};
