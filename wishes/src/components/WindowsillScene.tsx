import type { Skyline } from "@/lib/skyline";
import styles from "./WindowsillScene.module.css";

/** Deterministic star positions for a burned count, spread across the sky. */
function starPositions(count: number): { left: string; top: string }[] {
  return Array.from({ length: count }, (_, i) => ({
    left: `${8 + ((i * 37) % 84)}%`,
    top: `${10 + ((i * 53) % 62)}%`,
  }));
}

interface WindowsillSceneProps {
  burnedCount: number;
  foldedCount: number;
  /** The 13th slip glows instead of burning on reveal night. */
  revealGlow?: boolean;
  skyline: Skyline;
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
          {starPositions(burnedCount).map((pos, i) => (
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
      </div>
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
