import type { Landmarks } from "./types";

/**
 * Adelaide: a low-rise colonial row along North Terrace — St Francis'
 * Xavier Cathedral's modest dome and spire carrying the view, the Atlas
 * building's clock-tower gable beside it.
 */
export const ADELAIDE: Landmarks = {
  paths: [
    // The low row west of the cathedral.
    {
      d: "M0 100 V80 H36 V74 H74 V80 H112 V76 H150 V100 Z",
    },
    // St Francis' Xavier Cathedral: gable, then the dome and its lantern.
    {
      d: "M170 100 V56 H196 V48 H216 V56 H242 V100 H226 V70 H186 V100 Z",
    },
    { d: "M192 48 A16 16 0 0 1 224 48 Z" }, // the dome itself
    { d: "M204 32 A5 5 0 0 1 214 32 L214 40 H204 Z" }, // the lantern
    { d: "M207.5 32 V24 H210.5 V32 Z" }, // its spire
    // The General Post Office's clock tower.
    { d: "M268 100 V40 H282 V100 Z" },
    { d: "M264 40 H286 L285 34 H265 Z" },
    // The remaining terrace row to the parklands — broken by one visibly
    // empty stretch, the green gap around Victoria Square (the emptiness
    // is part of Adelaide's read).
    { d: "M300 100 V78 H356 V74 H412 V100 Z" },
    { d: "M452 100 V80 H502 V76 H560 V100 Z" },
  ],
};
