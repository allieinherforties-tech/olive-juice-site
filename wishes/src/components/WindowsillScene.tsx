import type { Skyline } from "@/lib/skyline";
import { protoStarPositions, starPositions, starSeed } from "@/lib/skyline";
import { LANDMARK_VIEWBOX } from "@/lib/skylines";
import RitualFlame from "./RitualFlame";
import SkylinePicker from "./SkylinePicker";
import styles from "./WindowsillScene.module.css";

// Not a Copy Deck row — the deck's burn button ("Set it alight") predates
// tap-to-burn: the folded wish itself is now the trigger, and this is its
// accessible name (the jar is decorative). Flagged in the PR for Allie's
// copyedit.
export const TAP_BURN_LABEL = "Burn tonight's wish";

/** Warm paper tones for the folded slips, inside the --paper family
 *  (review finding 2): pure white was the hardest edge in the scene. */
const SLIP_TONES = ["#f5f2ec", "#efe9dd", "#e9e1d3", "#f2ede4"] as const;

/**
 * Deterministic per-slip variation — the tumbled look of the approved
 * mock (art_3lO8fouR, Allie rework round 3: "the wishes are mixed up and
 * naturally in there"): a wide tilt in ±24°, a sink in ±10px, a size in
 * 0.8–1.15×, and one of four warm paper tones. Index-derived — never
 * Math.random — so server and client render the same slips and hydration
 * never drifts.
 */
export function slipVariation(i: number): {
  tilt: number;
  sink: number;
  scale: number;
  tone: string;
} {
  return {
    tilt: ((i * 47) % 49) - 24, // coprime with 49: cycles −24..+24
    sink: ((i * 31) % 21) - 10, // coprime with 21: cycles −10..+10
    // Two-decimal rounding keeps the scale honest (0.8 + 7*0.05 is
    // 1.1500000000000001 in IEEE floats — the style attribute must not
    // carry that tail).
    scale: Math.round((0.8 + ((i * 17) % 8) * 0.05) * 100) / 100, // 0.8×..1.15×
    tone: SLIP_TONES[i % SLIP_TONES.length],
  };
}

interface WindowsillSceneProps {
  burnedCount: number;
  foldedCount: number;
  /** The 13th slip glows instead of burning on reveal night. */
  revealGlow?: boolean;
  skyline: Skyline;
  /** Presence of the handler renders the surface-13 correction control. */
  onCityPick?: (cityKey: string) => void;
  /** Just sealed: the thirteen slips fold-and-settle into the jar
   *  (art_IDzTG1EM). Rendering-only — the save has already landed. */
  settling?: boolean;
  /** While a slip burns, the BurnOverlay's candle stands in and this
   *  scene candle's flame dims to an ember — one fire on screen at a
   *  time (review finding 1). Restored when the overlay leaves. */
  candleDormant?: boolean;
  /** The nightly opener re-ordered the fire's birth (Allie, Dec 19: the
   *  spark is the point — the lit candle read confusing): while the burn
   *  is pending, the candle stands unlit — no steady flame until the
   *  strike has earned one. It lights when the burn completes. */
  candleUnlit?: boolean;
  /** Tap-to-burn (OD-3): when a burn is the next action, the folded wish
   *  is the trigger. The queue-head slip glows and a labeled button (the
   *  AT path — the jar itself is aria-hidden) overlays the jar with a
   *  full-size hit area. Tap = gesture: the fixed shuffled order decides
   *  which wish burns, never the slip chosen. */
  canTapWish?: boolean;
  /** Presence of the handler arms the tap affordance. */
  onTapWish?: () => void;
  /** When burning, RitualApp passes the BurnOverlay through; it is
   *  anchored inside the jar row so the burn happens in the room. */
  burnSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * The one page that is the ritual: a jar on a windowsill, the night sky
 * through the window. Every visit shows exactly one next action (children).
 */
export default function WindowsillScene({
  burnedCount,
  foldedCount,
  revealGlow = false,
  skyline,
  onCityPick,
  settling = false,
  candleDormant = false,
  candleUnlit = false,
  canTapWish = false,
  onTapWish,
  burnSlot,
  children,
}: WindowsillSceneProps) {
  return (
    <div className={styles.scene}>
      <div
        className={styles.window}
        role="img"
        aria-label={`Night sky through the window with ${burnedCount} stars, view of ${skyline.label}`}
      >
        <div className={styles.sky}>
          {/* The rest-state sky (Allie, Dec 20: "there should be dots in
              the sky but not fully-formed stars. it should be clear that
              it's a sky"): a faint proto-star dot field is the sky's
              backdrop, present from the first seal onward. Formed stars
              layer on top — they belong only to nights actually lived. */}
          <div className={styles.protoStars} aria-hidden="true">
            {protoStarPositions(starSeed(skyline.id)).map((pos, i) => (
              <span
                key={i}
                className={styles.protoStar}
                style={
                  {
                    left: pos.left,
                    top: pos.top,
                    width: `${pos.size}px`,
                    height: `${pos.size}px`,
                    "--proto-o": pos.opacity.toFixed(2),
                    // Stagger the twinkle so the field shimmers, not blinks.
                    animationDelay: `${((i % 9) * 0.7).toFixed(2)}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          {starPositions(burnedCount, starSeed(skyline.id)).map((pos, i) => (
            <span
              key={i}
              className={styles.star}
              style={{ left: pos.left, top: pos.top }}
              aria-hidden="true"
            >
              ✦
            </span>
          ))}
        </div>
        {/* OD-3: the landmark layer — hand-authored SVG silhouettes for
            the eleven views (spires, domes, bridge cables) the bars can't
            draw. Decorative like the bars; the window's aria-label carries
            the meaning. Bars remain the fallback for cities without a
            landmark file. */}
        {skyline.landmarks ? (
          <svg
            className={styles.landmarks}
            viewBox={`0 0 ${LANDMARK_VIEWBOX.width} ${LANDMARK_VIEWBOX.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {skyline.landmarks.paths.map((path, i) =>
              path.stroke ? (
                <path
                  key={i}
                  d={path.d}
                  fill="none"
                  stroke="var(--sky-deep)"
                  strokeWidth="1.5"
                />
              ) : (
                <path key={i} d={path.d} fill={path.fill ?? "var(--sky-deep)"} />
              ),
            )}
          </svg>
        ) : skyline.silhouette.length > 0 ? (
          <div className={styles.skyline} aria-hidden="true">
            {skyline.silhouette.map((height, i) => (
              <span
                key={i}
                className={styles.building}
                style={{ height: `${(height * 100).toFixed(1)}%` }}
              />
            ))}
          </div>
        ) : null}
      </div>
      {onCityPick ? (
        <div className={styles.viewRow}>
          <SkylinePicker currentId={skyline.id} onPick={onCityPick} />
        </div>
      ) : null}
      <div className={styles.sill} />
      <div className={styles.jarRow}>
        <div
          className={`${styles.jar} ${settling ? styles.jarSettling : ""}`}
          aria-hidden="true"
        >
          {Array.from({ length: foldedCount }, (_, i) => {
            // Hand-varied, deterministic per slip (no Math.random — the
            // server and client must render the same slips): the tumbled
            // pile of the approved mock — a wide tilt, a sink, a size,
            // one of four warm paper tones. Allie rework round 3.
            const { tilt, sink, scale, tone } = slipVariation(i);
            return (
              <span
                key={i}
                className={`${styles.slip} ${
                  canTapWish && i === 0 ? styles.slipGlow : ""
                } ${revealGlow && i === foldedCount - 1 ? styles.slipGlow : ""}`}
                style={
                  {
                    ...(settling ? { "--i": i } : null),
                    "--tilt": `${tilt}deg`,
                    "--sink": `${sink}px`,
                    "--slip-scale": scale,
                    "--paper-tone": tone,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
        {/* Tap-to-burn: the gesture affordance sits OUTSIDE the aria-hidden
            jar so assistive tech can reach it; the gold-lit head slip shows
            pointer users which wish is next (the order is fixed — tap = go,
            never tap = choose). The ≥44px hit area clears WCAG 2.5.8 where
            the 26×16px slips cannot. */}
        {canTapWish && onTapWish ? (
          <button
            type="button"
            className={styles.tapBurn}
            aria-label={TAP_BURN_LABEL}
            onClick={onTapWish}
          />
        ) : null}
        <div className={styles.content}>{children}</div>
        <div
          className={styles.progress}
          role="img"
          aria-label={`${burnedCount} of 12 fires lit`}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={i}
              className={`${styles.dot} ${i < burnedCount ? styles.dotFilled : ""}`}
            />
          ))}
        </div>
        {burnSlot ? <div className={styles.burnAnchor}>{burnSlot}</div> : null}
        {/* The matchbox: Allie's real brass box (her photos, Dec 19): a slim
            rectangle of matte, hand-worked brass — brushed, gently
            irregular, never mirror-polished — with the long visible edge a
            solid band of metal (no striker window on it) and the short
            drawer slid open a breath, solid cobalt, no matches resting in
            the opening. */}
        <div className={styles.matchbox} aria-hidden="true" />
        {/* The ritual's fire: the candle stands on the sill beside the jar
            for as long as the jar holds slips (art_OAWQGxYU). The burn
            overlay's candle occupies the exact same spot — during a burn the
            two overlap; when the overlay's gutters out, this one remains. */}
        {foldedCount > 0 ? (
          <div
            className={`${styles.candle} ${candleUnlit ? styles.candleUnlit : ""}`}
            aria-hidden="true"
          >
            {candleUnlit ? <span className={styles.wick} /> : <RitualFlame dormant={candleDormant} />}
          </div>
        ) : null}
      </div>
    </div>
  );
}
