import type { Landmarks } from "./types";

/**
 * Madison, Wisconsin: the state capitol's dome dead center — the view
 * down Wisconsin Avenue, low isthmus rooftops on either side.
 */
export const MADISON: Landmarks = {
  paths: [
    // The near shore's low rooftops.
    { d: "M0 100 V86 H48 V82 H96 V88 H150 V100 Z" },
    // The capitol: the base drum, then the dome on its drum, lantern
    // and the small statue on top.
    {
      d: "M204 100 V70 A76 30 0 0 1 356 70 V100 Z", // the wide base
    },
    {
      d: "M244 70 V52 A36 30 0 0 1 316 70 Z", // the dome itself
    },
    { d: "M274 34 L280 22 L286 34 Z" }, // the lantern
    { d: "M278.5 22 V14 H281.5 V22 Z" }, // the statue
    // The isthmus's low houses to the lakes.
    {
      d: "M380 100 V88 H420 V84 H470 V90 H516 V86 H560 V100 Z",
    },
  ],
};
