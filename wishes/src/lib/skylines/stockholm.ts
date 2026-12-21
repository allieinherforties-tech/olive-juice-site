import type { Landmarks } from "./types";

/**
 * Stockholm: Stadshuset (City Hall) on the water's edge — the squat brick
 * tower topped by the three crowns — with the old town's ridgeline and a
 * church spire behind.
 */
export const STOCKHOLM: Landmarks = {
  paths: [
    // Old town ridge: Gamla Stan's stepped gables.
    {
      d: "M0 100 V74 H22 V66 H40 V60 L48 54 L56 60 H74 V68 H96 V62 H116 V70 H140 V64 H158 V100 Z",
    },
    // Tyska kyrkan's (German church) copper spire.
    { d: "M78 62 V30 L83 22 L88 30 V62 Z" },
    { d: "M81 22 V12 H85 V22 Z" },
    // Stadshuset: the 106m tower, lantern and the three crowns.
    {
      d: "M300 100 V30 H312 V22 H330 V30 H342 V100 H322 V38 H320 V100 Z",
    },
    // The lantern top, and the three crowns fanning from its tip — tiny
    // ticks, each a spike apart: at 200px the fan IS the identifier.
    { d: "M316 22 V16 L321 10 L326 16 V22 Z" },
    { d: "M321 10 L312.5 3.5 L313.5 2.5 L321.5 9 Z" },
    { d: "M320 10 V2 H322 V10 Z" },
    { d: "M320.5 9 L328.5 2.5 L329.5 3.5 L321.5 10 Z" },
    // Kungsholmen's low shore toward the right.
    { d: "M360 100 V82 H420 V76 H480 V80 H560 V100 Z" },
  ],
};
