import type { Landmarks } from "./types";

/**
 * Pittsburgh: the Golden Triangle at the Point — PPG Place's neo-gothic
 * glass towers with their spiky pointed crowns, US Steel Tower's wide
 * drum behind them, and the low north-shore bank around it. The pointed
 * gothic roofline is the city's signature.
 */
export const PITTSBURGH: Landmarks = {
  paths: [
    // The west bank: low warehouses toward the West End.
    { d: "M0 100 V82 H36 V78 H72 V84 H104 V100 Z" },
    // US Steel Tower: the wide, blunt drum — Pittsburgh's biggest mass,
    // 64th floor of sheer width with its small chamfered crown.
    {
      d: "M400 100 V34 H402 L408 28 H456 L462 34 V36 H464 V100 Z",
    },
    // One PPG Place's center tower: the sharp gothic spikes at its crown —
    // the glass tower that reads as a candelabra against the sky.
    {
      d: "M180 100 V48 H186 L190 34 L194 40 L200 20 L204 40 L208 34 L212 48 H218 V100 Z",
    },
    // Its flanking twin, smaller and set left.
    {
      d: "M144 100 V60 H148 L152 48 L156 54 L160 38 L164 54 L168 48 L172 60 H176 V100 Z",
    },
    // The far flanking twin, right.
    {
      d: "M222 100 V62 H226 L230 50 L234 56 L238 40 L242 56 L246 50 L250 62 H254 V100 Z",
    },
    // BNY Mellon Center: the plain slab between PPG and US Steel, one
    // pitched chamfer.
    { d: "M292 100 V36 H336 L340 44 V100 Z" },
    // The east bank: Station Square's low shore.
    {
      d: "M480 100 V80 H512 V76 H544 V82 H560 V100 Z",
    },
  ],
};
