import type { Skyline } from "@/lib/skyline";
import { starPositions, starSeed } from "@/lib/skyline";
import RitualFlame from "./RitualFlame";
import SkylinePicker from "./SkylinePicker";
import styles from "./WindowsillScene.module.css";

/** Warm paper tones for the folded slips, inside the --paper family
 *  (review finding 2): pure white was the hardest edge in the scene. */
const SLIP_TONES = ["#f5f2ec", "#efe9dd", "#e9e1d3", "#f2ede4"] as const;

/**
 * Deterministic per-slip variation (review finding 2): a tilt in ±7°,
 * a sink in ±3px, and one of four warm paper tones. Index-derived —
 * never Math.random — so server and client render the same slips and
 * hydration never drifts.
 */
export function slipVariation(i: number): {
  tilt: number;
  sink: number;
  tone: string;
} {
  return {
    tilt: ((i * 47) % 15) - 7, // coprime with 15: cycles −7..+7
    sink: ((i * 31) % 7) - 3, // coprime with 7: cycles −3..+3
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
  /** Just sealed: the thirteen slips fold-and-settle into the bowl
   *  (art_IDzTG1EM). Rendering-only — the save has already landed. */
  settling?: boolean;
  /** While a slip burns, the BurnOverlay's candle stands in and this
   *  scene candle's flame dims to an ember — one fire on screen at a
   *  time (review finding 1). Restored when the overlay leaves. */
  candleDormant?: boolean;
  /** When burning, RitualApp passes the BurnOverlay through; it is
   *  anchored inside the bowl row so the burn happens in the room. */
  burnSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * The one page that is the ritual: a bowl on a windowsill, the night sky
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
        {skyline.silhouette.length > 0 ? (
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
      <div className={styles.bowlRow}>
        <div
          className={`${styles.bowl} ${settling ? styles.bowlSettling : ""}`}
          aria-hidden="true"
        >
          {Array.from({ length: foldedCount }, (_, i) => {
            // Hand-varied, deterministic per slip (no Math.random — the
            // server and client must render the same slips): a tilt in
            // ±7°, a sink in ±3px, one of four warm paper tones. Review
            // finding 2: identical flat chips read as a keyboard, not a
            // bowl of folded paper.
            const { tilt, sink, tone } = slipVariation(i);
            return (
              <span
                key={i}
                className={`${styles.slip} ${revealGlow && i === foldedCount - 1 ? styles.slipGlow : ""}`}
                style={
                  {
                    ...(settling ? { "--i": i } : null),
                    "--tilt": `${tilt}deg`,
                    "--sink": `${sink}px`,
                    "--paper-tone": tone,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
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
        {/* The ritual's fire: the candle stands on the sill beside the bowl
            for as long as the bowl holds slips (art_OAWQGxYU). The burn
            overlay's candle occupies the exact same spot — during a burn the
            two overlap; when the overlay's gutters out, this one remains. */}
        {foldedCount > 0 ? (
          <div className={styles.candle} aria-hidden="true">
            <RitualFlame dormant={candleDormant} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
