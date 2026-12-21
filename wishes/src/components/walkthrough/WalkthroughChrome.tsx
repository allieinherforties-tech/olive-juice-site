import Link from "next/link";
import styles from "./WalkthroughChrome.module.css";

/**
 * Fixed chrome for every walkthrough screen: the staging-only banner and
 * the back control to the index. Free navigation both ways, per the QA
 * request — a plain link, so it carries no motion of its own and jumps
 * inherit the reduced-motion behavior of the screens they render.
 */
export default function WalkthroughChrome({
  stageTitle,
}: {
  stageTitle?: string;
}) {
  return (
    <div className={styles.chrome} role="complementary" aria-label="Walkthrough controls">
      <p className={styles.banner}>
        Staging walkthrough{stageTitle ? ` · ${stageTitle}` : ""} · nothing
        here is real
      </p>
      <Link className={styles.back} href="/walkthrough">
        ← Walkthrough index
      </Link>
    </div>
  );
}
