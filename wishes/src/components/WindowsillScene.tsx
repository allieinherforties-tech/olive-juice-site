import type { Skyline } from "@/lib/skyline";
import { starPositions, starSeed } from "@/lib/skyline";
import SkylinePicker from "./SkylinePicker";
import styles from "./WindowsillScene.module.css";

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
          {Array.from({ length: foldedCount }, (_, i) => (
            <span
              key={i}
              className={`${styles.slip} ${revealGlow && i === foldedCount - 1 ? styles.slipGlow : ""}`}
              style={settling ? ({ "--i": i } as React.CSSProperties) : undefined}
            />
          ))}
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
        {foldedCount > 0 ? <div className={styles.candle} aria-hidden="true" /> : null}
      </div>
    </div>
  );
}
