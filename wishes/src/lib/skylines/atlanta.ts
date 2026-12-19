import type { Landmarks } from "./types";

/**
 * Atlanta: Bank of America Plaza's tall wedge crowned by its spire, the
 * Westin's cylindrical drum, and the midtown cluster around them.
 */
export const ATLANTA: Landmarks = {
  paths: [
    // Midtown's lower shoulders.
    { d: "M0 100 V76 H40 V70 H86 V76 H130 V100 Z" },
    // The Westin Peachtree: the cylindrical drum.
    {
      d: "M150 100 V36 A14 14 0 0 1 178 36 V100 H164 V42 H164 V100 Z",
    },
    // Bank of America Plaza: the stepped wedge with the spire.
    {
      d: "M200 100 V28 H212 V20 H224 V12 H236 V20 H248 V28 H260 V100 Z",
    },
    { d: "M229 12 V2 H231 V12 Z" }, // the 277ft spire
    // SunTrust's setbacks.
    { d: "M274 100 V52 H286 V44 H298 V52 H310 V100 Z" },
    // Midtown cluster and the Atlantic Station blocks.
    { d: "M324 100 V48 H340 V100 Z" },
    { d: "M352 100 V60 H366 V100 Z" },
    // The low southern field.
    {
      d: "M380 100 V80 H412 V74 H448 V80 H484 V76 H520 V82 H560 V100 Z",
    },
  ],
};
