import type { Landmarks } from "./types";

/**
 * Los Angeles: the low-sprawling basin with a cluster of downtown towers
 * (the US Bank wedge and the Wilshire Grande) rising over hill ridges —
 * the skyline of distance and haze, not wall-to-wall high rise.
 */
export const LOS_ANGELES: Landmarks = {
  paths: [
    // The San Gabriels: the far mountain backdrop behind the whole basin —
    // the differentiator the flat-Gulf cities don't have.
    { d: "M0 100 V82 Q 70 72 150 78 Q 250 68 340 76 Q 440 70 560 80 V100 Z" },
    // The Hollywood hills' ridgeline in the west.
    { d: "M0 100 V78 Q 40 66 90 74 Q 130 80 170 74 Q 200 70 226 78 L226 100 Z" },
    // Downtown cluster: US Bank Tower's circular crown.
    { d: "M238 100 V34 H252 V28 L258 24 L264 28 V34 H278 V100 Z" },
    // The Wilshire Grande slab, its thin spire riding just right of the
    // crown (the needle that says "modern LA", not "generic slab").
    { d: "M288 100 V46 H306 V100 Z" },
    { d: "M299 46 V37 H300.5 V46 Z" },
    // The intercontinental's tapered top.
    { d: "M316 100 V38 L324 32 L332 38 V100 Z" },
    // A mid-rise pair behind.
    { d: "M342 100 V58 H356 V100 Z" },
    { d: "M362 100 V52 H374 V100 Z" },
    // The basin's low sprawl eastward.
    {
      d: "M390 100 V80 H420 V74 H456 V80 H492 V76 H528 V82 H560 V100 Z",
    },
  ],
};
