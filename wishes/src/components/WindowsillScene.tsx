import type { Skyline } from "@/lib/skyline";
import { starSeed } from "@/lib/skyline";
import SkylinePicker from "./SkylinePicker";
import styles from "./WindowsillScene.module.css";

/** Deterministic star positions for a burned count, spread across the sky.
 *  Seeded by the city key so each view has its own arrangement. */
function starPositions(
  count: number,
  seed: number,
): { left: string; top: string }[] {
  // Lehmer LCG: same count + seed, same sky — no hydration surprises.
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({
    left: `${(8 + next() * 84).toFixed(2)}%`,
    top: `${(10 + next() * 62).toFixed(2)}%`,
  }));
}

interface WindowsillSceneProps {
  burnedCount: number;
  foldedCount: number;
  /** The 13th slip glows instead of burning on reveal night. */
  revealGlow?: boolean;
  skyline: Skyline;
  /** Presence of the handler renders the surface-13 correction control. */
  onCityPick?: (cityKey: string) => void;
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
        <div className={styles.bowl} aria-hidden="true">
          {Array.from({ length: foldedCount }, (_, i) => (
            <span
              key={i}
              className={`${styles.slip} ${revealGlow && i === foldedCount - 1 ? styles.slipGlow : ""}`}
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
      </div>
    </div>
  );
}
