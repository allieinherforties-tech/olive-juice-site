import type { Landmarks } from "./types";

/**
 * Sacramento: the Tower Bridge's twin lift towers, their swing-span
 * cables, and the low riverfront row on either bank.
 */
export const SACRAMENTO: Landmarks = {
  paths: [
    // West bank's low frontage.
    { d: "M0 100 V88 H44 V84 H92 V90 H140 V100 Z" },
    // West lift tower: the tall frame with the pointed cap — the lift-span
    // machinery house, perched above the frame.
    { d: "M196 100 V34 H206 V26 H226 V34 H236 V100 H218 V44 H214 V100 Z" },
    { d: "M210 26 L216 14 L222 26 Z" },
    // East lift tower, mirroring.
    { d: "M324 100 V34 H334 V26 H354 V34 H364 V100 H346 V44 H342 V100 Z" },
    { d: "M338 26 L344 14 L350 26 Z" },
    // The suspended span's cables between and beyond the towers.
    {
      d: "M0 74 Q 100 52 196 30 M364 30 Q 460 52 560 74 M196 34 Q 280 58 364 34",
      stroke: true,
    },
    // Hangers dropping from cable to deck.
    {
      d: "M60 67 V86 M110 55 V86 M156 42 V86 M240 46 V86 M280 48 V86 M320 46 V86 M404 42 V86 M450 55 V86 M500 67 V86",
      stroke: true,
    },
    // The deck itself.
    { d: "M0 88 L560 82 L560 87 L0 93 Z" },
    // East bank's low frontage.
    {
      d: "M400 100 V90 H444 V86 H496 V92 H560 V100 Z",
    },
  ],
};
