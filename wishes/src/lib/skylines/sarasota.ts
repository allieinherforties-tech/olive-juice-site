import type { Landmarks } from "./types";

/**
 * Sarasota: a deliberately low, flat bayfront row — recognition through
 * restraint. The John Ringling Towers' short lantern, a couple of mid-rise
 * condo slabs, palm-soft rooflines, and the flat water line.
 */
export const SARASOTA: Landmarks = {
  paths: [
    // The flat bayfront row.
    {
      d: "M0 100 V88 H52 V84 H108 V88 H160 V100 Z",
    },
    // The John Ringling Towers on Palm Avenue: mid-rise, lantern top.
    { d: "M176 100 V62 H194 V100 Z" },
    { d: "M180 62 V54 H190 V62 Z" },
    { d: "M183 54 V48 H187 V54 Z" }, // the short lantern
    // A mid-rise condo slab.
    { d: "M210 100 V70 H234 V100 Z" },
    // Low bayfront retail and palm-soft rooflines.
    {
      d: "M250 100 V86 H296 V82 H344 V88 H392 V100 Z",
    },
    // The Marina Jack's low roof.
    { d: "M410 100 V90 H462 V90 L454 84 H418 Z" },
    // The flat water edge to the bay.
    { d: "M480 100 V94 H560 V100 Z" },
  ],
};
