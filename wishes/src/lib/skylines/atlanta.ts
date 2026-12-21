import type { Landmarks } from "./types";

/**
 * Atlanta: two separated clusters — the Westin's cylindrical drum and the
 * Georgia-Pacific slab downtown, then the gap, then Bank of America
 * Plaza's wedge and spire standing clearly taller and alone in Midtown.
 */
export const ATLANTA: Landmarks = {
  paths: [
    // Downtown's lobe: the Westin Peachtree drum and the Georgia-Pacific
    // slab beside it.
    { d: "M128 100 V36 A14 14 0 0 1 156 36 V100 Z" },
    { d: "M168 100 V44 H192 V100 Z" },
    // The gap: only low filler between the two lobes — the separation is
    // the diagnostic (one city, two skylines).
    { d: "M204 100 V86 H262 V100 Z" },
    // Bank of America Plaza: the stepped wedge with the spire, clearly
    // taller and alone in its Midtown lobe.
    {
      d: "M280 100 V28 H292 V20 H304 V12 H316 V20 H328 V28 H340 V100 Z",
    },
    { d: "M309 12 V2 H311 V12 Z" }, // the 277ft spire
    // The low southern field.
    {
      d: "M356 100 V78 H392 V74 H432 V80 H472 V76 H516 V82 H560 V100 Z",
    },
  ],
};
