import type { Landmarks } from "./types";

/**
 * Houston: the Williams Tower standing alone far out in Uptown — the
 * detached slab over empty low sprawl is the story — then the downtown
 * cluster: the Wells Fargo S-crown's alternating setbacks and the
 * JPMorgan Chase gabled roofline with its notched crest.
 */
export const HOUSTON: Landmarks = {
  paths: [
    // Low Gulf-coast sprawl, running under the Williams Tower and keeping
    // the gap between it and downtown empty of towers.
    {
      d: "M0 100 V84 H44 V80 H92 V86 H140 V82 H190 V86 H226 V100 Z",
    },
    // The Williams (Transco) Tower: a tapered prairie skyscraper alone.
    { d: "M158 100 V30 L172 24 L186 30 V100 Z" },
    // Wells Fargo Plaza: the S-shaped setbacks, alternating direction
    // twice down the crown.
    { d: "M240 100 V36 H258 V28 H276 V36 H294 V28 H312 V100 Z" },
    // JPMorgan Chase Tower: the blunt gable with its notched crest —
    // a peak that was never a triangle.
    { d: "M328 100 V28 L340 18 H344 V14 H352 V18 H356 L368 28 V100 Z" },
    // Bank of America Center: the Dutch gable shoulders.
    { d: "M382 100 V44 L388 34 L394 44 V100 Z" },
    { d: "M394 100 V48 H416 V100 Z" },
    // The rest of the cluster and the sprawl east.
    { d: "M430 100 V56 H450 V100 Z" },
    {
      d: "M464 100 V78 H498 V72 H536 V80 H560 V100 Z",
    },
  ],
};
