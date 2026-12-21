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
    // The John Ringling Towers on Palm Avenue: mid-rise, lantern top —
    // the only vertical gesture in the view, kept low.
    { d: "M176 100 V72 H194 V100 Z" },
    { d: "M180 72 V64 H190 V72 Z" },
    { d: "M180 64 L185 58 L190 64 Z" }, // the peaked cap
    // A mid-rise condo slab, below the Ringling's crown.
    { d: "M210 100 V74 H234 V100 Z" },
    // Low bayfront retail and palm-soft rooflines.
    {
      d: "M250 100 V86 H296 V82 H344 V88 H392 V100 Z",
    },
    // One palm crown breaking the cornice line — a starburst of fronds.
    {
      d: "M132 90 L123 84 L124.5 82 L133 88 Z M131 88 L130.5 78 L132.5 78 L133 88 Z M132 88 L140 82 L141 84 L133 90 Z",
    },
    // The Marina Jack's low roof.
    { d: "M410 100 V90 H462 V90 L454 84 H418 Z" },
    // The flat water edge to the bay.
    { d: "M480 100 V94 H560 V100 Z" },
  ],
};
