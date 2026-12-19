import styles from "./RitualFlame.module.css";

interface RitualFlameProps {
  /** One-shot flare synced to the slip's catch (overlay burn only). */
  flare?: boolean;
  /** One-flame rule: dimmed to a low ember while another flame speaks. */
  dormant?: boolean;
}

/**
 * The ritual's living flame: three layers (outer tongues, inner glow, hot
 * core) whose flicker timings — 2.3s, 1.7s, 0.9s, over a 2.9s light-breath —
 * never share a period, so the fire never visibly loops. The outer layer's
 * sway leans toward the bowl, the direction the slip arrives from. The
 * light spill warms the bowl, slips and sill around the flame.
 *
 * Decorative throughout: every parent renders this aria-hidden.
 */
export default function RitualFlame({
  flare = false,
  dormant = false,
}: RitualFlameProps) {
  return (
    <span
      className={`${styles.flame} ${flare ? styles.flare : ""} ${
        dormant ? styles.dormant : ""
      }`}
      aria-hidden="true"
    >
      <span className={styles.flameOuter} />
      <span className={styles.flameGlow} />
      <span className={styles.flameCore} />
      <span className={styles.spill} />
    </span>
  );
}
