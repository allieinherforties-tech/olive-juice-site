import type { Landmarks } from "./types";
import { NEW_YORK } from "./new-york";
import { BROOKLYN_FLATBUSH } from "./brooklyn-flatbush";
import { BROOKLYN_BROWNSTONE } from "./brooklyn";
import { LOS_ANGELES } from "./los-angeles";
import { STOCKHOLM } from "./stockholm";
import { ATLANTA } from "./atlanta";
import { MADISON } from "./madison";
import { HOUSTON } from "./houston";
import { SACRAMENTO } from "./sacramento";
import { ADELAIDE } from "./adelaide";
import { SARASOTA } from "./sarasota";
import { WAYLAND } from "./wayland";
import { CATSKILLS } from "./catskills";
import { SAN_FRANCISCO } from "./san-francisco";
import { CINCINNATI } from "./cincinnati";
import { PITTSBURGH } from "./pittsburgh";
import { HUNTSVILLE } from "./huntsville";

export type { Landmarks, LandmarkPath } from "./types";
export { LANDMARK_VIEWBOX } from "./types";

/**
 * The registry catalog rows look up by catalog id. The Brooklyn variant
 * rides its own id ("us-new-york-brooklyn") — one city key cannot carry
 * two silhouettes, and the picker labels it as the view it is.
 */
export const LANDMARKS: Record<string, Landmarks> = {
  "us-new-york": NEW_YORK,
  "us-new-york-brooklyn": BROOKLYN_FLATBUSH,
  "us-new-york-brownstone": BROOKLYN_BROWNSTONE,
  "us-los-angeles": LOS_ANGELES,
  "se-stockholm": STOCKHOLM,
  "us-atlanta": ATLANTA,
  "us-madison": MADISON,
  "us-houston": HOUSTON,
  "us-sacramento": SACRAMENTO,
  "au-adelaide": ADELAIDE,
  "us-sarasota": SARASOTA,
  "us-wayland": WAYLAND,
  "us-catskills": CATSKILLS,
  "us-san-francisco": SAN_FRANCISCO,
  "us-cincinnati": CINCINNATI,
  "us-pittsburgh": PITTSBURGH,
  "us-huntsville": HUNTSVILLE,
};

export function landmarksFor(cityKey: string): Landmarks | undefined {
  return LANDMARKS[cityKey];
}
