import type { Landmarks } from "./types";

/**
 * The Catskills, New York: rustic mountain country — two layered ridges
 * rolling across the window, a band of scattered pines on the near slope,
 * and a hint of village lights in the valley between them (gold, the
 * stars' own language, per the scene's palette).
 */
export const CATSKILLS: Landmarks = {
  paths: [
    // The far ridge: big, slow peaks against the sky.
    {
      d: "M0 100 V58 Q 40 38 90 46 Q 140 26 200 40 Q 260 22 320 38 Q 380 28 440 44 Q 500 36 560 50 V100 Z",
    },
    // The near ridge: darker, lower, rolling the other way.
    {
      d: "M0 100 V74 Q 60 62 120 70 Q 180 58 240 68 Q 300 60 360 70 Q 420 62 480 72 Q 520 66 560 74 V100 Z",
    },
    // Scattered pines on the near slope: narrow triangles at varied
    // heights, one path of many spires.
    {
      d: [
        "M28 100 L35 72 L42 100 Z",
        "M58 100 L64 80 L70 100 Z",
        "M96 100 L104 68 L112 100 Z",
        "M148 100 L154 78 L160 100 Z",
        "M196 100 L205 66 L214 100 Z",
        "M258 100 L264 76 L270 100 Z",
        "M312 100 L321 64 L330 100 Z",
        "M368 100 L374 78 L380 100 Z",
        "M428 100 L437 70 L446 100 Z",
        "M492 100 L498 80 L504 100 Z",
        "M528 100 L536 74 L544 100 Z",
      ].join(" "),
    },
    // The village in the valley: a hint of lights between the ridges —
    // tiny gold diamonds, the stars' own token, low in the gap.
    {
      d: [
        "M150 88 l3 -4 l3 4 l-3 4 Z",
        "M170 92 l3 -4 l3 4 l-3 4 Z",
        "M194 86 l3 -4 l3 4 l-3 4 Z",
        "M216 90 l3 -4 l3 4 l-3 4 Z",
        "M238 94 l3 -4 l3 4 l-3 4 Z",
        "M262 88 l3 -4 l3 4 l-3 4 Z",
      ].join(" "),
      fill: "var(--gold)",
    },
  ],
};
