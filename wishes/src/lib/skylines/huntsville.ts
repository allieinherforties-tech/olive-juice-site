import type { Landmarks } from "./types";

/**
 * Huntsville: Rocket City — the Saturn V standing vertical at the U.S.
 * Space & Rocket Center, the 363-foot moon rocket towering over the
 * low-rise city around it. The rocket alone is the skyline.
 */
export const HUNTSVILLE: Landmarks = {
  paths: [
    // The low-rise west: one-story buildings and treetops along the
    // parkway.
    {
      d: "M0 100 V86 H24 V82 H50 V88 H60 V100 Z",
    },
    // The display pad: the rocket stands on its cradle, clear of the
    // ground line.
    { d: "M60 100 V92 H150 V100 Z" },
    // The Saturn V: one 363-foot column — the escape tower's slim mast,
    // then the body tapering up from its fins. It towers over everything,
    // standing clear of the jar's glass in the left band.
    { d: "M100.5 10 V2 H107.5 V10 Z" }, // the escape tower's mast
    {
      d: "M88 92 V56 H92 V22 Q92 12 104 10 Q116 12 116 22 V56 H120 V92 Z",
    }, // the body: the S-IC widest, a step in at the interstage, the
    // upper stage narrower, and the nose rounded
    // The S-IC's fins flaring at the base.
    { d: "M76 92 L88 62 V92 Z" },
    { d: "M120 62 L132 92 H120 Z" },
    // The Davidson Center: the Space Center's low, wide glass hangar —
    // a real Saturn V lies inside it, horizontal.
    { d: "M170 100 V76 H240 V70 H300 V100 Z" },
    // The low-rise east: the parkway's motels and offices.
    {
      d: "M330 100 V84 H380 V78 H430 V86 H480 V82 H560 V100 Z",
    },
  ],
};
