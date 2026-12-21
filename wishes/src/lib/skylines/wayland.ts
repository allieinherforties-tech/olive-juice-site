import type { Landmarks } from "./types";

/**
 * Wayland, Massachusetts: small-town New England — the white steeple of
 * the First Parish meetinghouse over a soft tree line, rooftops tucked
 * low beneath.
 */
export const WAYLAND: Landmarks = {
  paths: [
    // The soft tree line, rolling with occasional taller crowns.
    {
      d: "M0 100 V82 Q 20 76 38 80 Q 52 72 68 78 Q 84 70 102 76 Q 120 72 138 79 Q 154 74 170 80 Q 188 76 206 82 V100 Z",
    },
    // The First Parish meetinghouse: gable roof, then the steeple —
    // its base, belfry, and pointed spire.
    {
      d: "M240 100 V74 H292 V100 H278 V82 H254 V100 Z",
    },
    { d: "M254 74 L266 64 L278 74 Z" }, // the gable roof
    { d: "M258 64 V54 H274 V64 Z" }, // the steeple's base
    // The belfry: open, two posts — a New England stage, not a spike.
    { d: "M262 54 V44 H264 V54 Z M268 54 V44 H270 V54 Z" },
    { d: "M266 44 L266 26 L268 20 L270 26 L270 44 Z" }, // the pointed spire
    { d: "M267.6 20 V14 H269 V20 Z" }, // the weathervane
    // A few tucked rooftops east of the green.
    {
      d: "M320 100 V88 H366 V84 H416 V90 H470 V86 H522 V92 H560 V100 Z",
    },
  ],
};
