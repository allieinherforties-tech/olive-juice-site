import type { Landmarks } from "./types";

/**
 * North Brooklyn / Flatbush Ave view of NYC: the Manhattan Bridge's twin
 * neo-classical towers and cables over the East River, the lower Manhattan
 * skyline rising behind.
 */
export const BROOKLYN_FLATBUSH: Landmarks = {
  paths: [
    // Lower Manhattan behind the bridge: 8 WTC block, 3 WTC shoulder,
    // One WTC's taper and antenna (left of frame), midtown midrise behind.
    {
      d: "M0 100 V72 H10 V60 H20 V44 L30 22 L40 44 V58 H56 V70 H72 V62 H86 V100 Z",
    },
    { d: "M29 22 V8 H31 V22 Z" }, // One WTC's antenna
    // Brooklyn shore: Dumbo rooftops under the bridge.
    { d: "M0 100 V92 H34 V88 H70 V92 H104 V100 Z" },
    // The bridge deck sweeping across.
    {
      d: "M0 84 C140 68 420 68 560 84 L560 88 C420 72 140 72 0 88 Z",
    },
    // East tower.
    {
      d: "M118 100 V30 H126 V26 H142 V22 H160 V26 H176 V30 H184 V100 H164 V44 H138 V100 Z",
    },
    { d: "M138 44 H164 V40 H138 Z" }, // the tower's arch void (as a band)
    // West tower, mirroring.
    {
      d: "M376 100 V30 H384 V26 H400 V22 H418 V26 H434 V30 H442 V100 H422 V44 H396 V100 Z",
    },
    // Main cables: anchored at deck height, sagging between the towers,
    // rising over them.
    {
      d: "M0 90 Q 150 34 151 24 M151 24 Q 267 66 383 24 M383 24 Q 385 34 560 90",
      stroke: true,
    },
    // Suspender lines hanging from cable to deck.
    {
      d: "M60 55 V80 M90 61 V80 M120 47 V82 M180 47 V82 M210 53 V80 M240 58 V80 M270 61 V80 M290 63 V80 M320 63 V80 M350 61 V80 M380 58 V80 M410 53 V80 M440 47 V82 M500 61 V80 M530 55 V80",
      stroke: true,
    },
  ],
};
