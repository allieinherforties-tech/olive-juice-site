import type { Landmarks } from "./types";

/**
 * New York City, seen head-on: a midrise field with the Empire State
 * Building's stepped crown and spire, One WTC's tapered shoulders and
 * antenna, and a slim luxury tower between them.
 */
export const NEW_YORK: Landmarks = {
  paths: [
    // West midrise field.
    { d: "M0 100 V78 H44 V70 H92 V76 H138 V82 H172 V100 Z" },
    // Empire State Building: setbacks climbing to the spire.
    {
      d: "M182 100 V56 H194 V46 H204 V40 H212 V14 H215 V4 L217 1 L219 4 V14 H222 V40 H232 V46 H244 V56 H252 V100 Z",
    },
    // Midtown tower.
    { d: "M266 100 V42 H284 V100 Z" },
    // One World Trade Center: tapered shoulders and antenna.
    { d: "M296 100 V40 L308 18 L320 40 V100 Z" },
    { d: "M307 18 V4 H309 V18 Z" },
    // Midtown tower.
    { d: "M334 100 V50 H350 V100 Z" },
    // 432 Park-class slim tower.
    { d: "M362 100 V30 H374 V100 Z" },
    // East midrise field to the river.
    {
      d: "M388 100 V64 H418 V56 H448 V66 H478 V60 H506 V72 H530 V78 H560 V100 Z",
    },
  ],
};
