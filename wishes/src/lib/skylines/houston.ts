import type { Landmarks } from "./types";

/**
 * Houston: the downtown cluster's distinctive stepped setbacks — the
 * Wells Fargo S-crown, the JPMorgan Chase gabled roofline, the Williams
 * Tower's tapered shoulders far out.
 */
export const HOUSTON: Landmarks = {
  paths: [
    // Low Gulf-coast sprawl westward.
    { d: "M0 100 V84 H44 V80 H92 V86 H140 V100 Z" },
    // The Williams (Transco) Tower: a tapered prairie skyscraper alone.
    { d: "M158 100 V30 L172 24 L186 30 V100 Z" },
    // Wells Fargo Plaza: the S-shaped setbacks.
    { d: "M204 100 V36 H222 V28 H240 V36 H258 V28 H276 V100 Z" },
    // JPMorgan Chase Tower: the gabled top.
    { d: "M292 100 V26 L310 18 L328 26 V100 Z" },
    // Bank of America Center: the Dutch gable shoulders.
    { d: "M342 100 V44 L348 34 L354 44 V100 Z" },
    { d: "M354 100 V48 H376 V100 Z" },
    // The rest of the cluster and the sprawl east.
    { d: "M390 100 V56 H410 V100 Z" },
    {
      d: "M424 100 V78 H458 V72 H496 V80 H532 V76 H560 V100 Z",
    },
  ],
};
