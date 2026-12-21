import type { Landmarks } from "./types";

/**
 * San Francisco: the hills and their towers — Sutro's three-pronged truss
 * on its ridge, the Transamerica pyramid's taper over the financial
 * district, Coit Tower on its knoll, the Bay Bridge's deck and towers
 * reaching east, all riding steep hill lines in the window strip.
 */
export const SAN_FRANCISCO: Landmarks = {
  paths: [
    // The western hills: a steep, rolling roofline.
    {
      d: "M0 100 V64 Q 40 50 80 58 Q 120 44 160 56 Q 200 48 240 60 Q 280 52 320 62 V100 Z",
    },
    // The downtown ridge: steeper, taller, east of the hills.
    {
      d: "M320 100 V56 Q 360 40 400 50 Q 440 36 480 52 Q 520 44 560 58 V100 Z",
    },
    // Sutro Tower: the three-pronged truss on its ridge (the twin peaks
    // of the radio skyline), left of center on the high ground.
    { d: "M96 58 V30 H100 V58 Z" }, // the central mast
    { d: "M84 58 L88 34 L92 58 Z" }, // the south prong
    { d: "M104 58 L108 34 L112 58 Z" }, // the north prong
    { d: "M84 40 H112" }, // the cross truss
    { d: "M88 48 H108" },
    // The Transamerica pyramid: the tall taper with its wingspin, the
    // financial district's needle.
    { d: "M368 100 L384 18 L400 100 Z" },
    { d: "M384 18 V8" }, // the spire above the crown
    // Salesforce Tower: the city's tallest — the softly bulging crown
    // rising past the pyramid's tip, east of it along the ridge.
    { d: "M416 100 V26 Q416 14 424 14 Q432 14 432 26 V100 Z" },
    // Coit Tower: the cylindrical shaft on its Telegraph Hill knoll.
    { d: "M300 100 V62 H316 V100 Z" },
    { d: "M298 62 H318 L308 54 Z" }, // the cap
    // The Bay Bridge: the deck running east, its two towers and the
    // catenary between them (stroked lines, like the other bridges).
    { d: "M400 78 H560", stroke: true },
    { d: "M440 78 V50 H446 V78 Z" }, // the west tower
    { d: "M520 78 V50 H526 V78 Z" }, // the east tower
    { d: "M400 74 Q 440 62 446 62 Q 486 62 523 62 Q 540 62 560 74", stroke: true }, // the west span's catenary
    { d: "M446 62 Q 486 74 523 62", stroke: true }, // the main span's curve
  ],
};
