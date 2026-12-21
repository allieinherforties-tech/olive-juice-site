import Link from "next/link";
import styles from "./WalkthroughChrome.module.css";

/**
 * Fixed chrome for every walkthrough screen: the back control to the
 * index. Free navigation both ways, per the QA request — a plain link,
 * so it carries no motion of its own and jumps inherit the reduced-motion
 * behavior of the screens they render.
 *
 * Deliberately claim-free (Allie, Dec 21: the "Staging walkthrough ·
 * nothing here is real" banner must never render for users): this is the
 * only chrome for every walkthrough surface, so a staging claim here
 * cannot resurface on another page. It was removed outright, not
 * env-gated — the route already 404s without BURN_PREVIEW=1, so the
 * banner added nothing even on staging, and a wrapped banner inflated
 * this fixed bar past the page's 64px bottom reserve, covering the
 * reveal screen's export button at 390px.
 */
export default function WalkthroughChrome() {
  return (
    <div className={styles.chrome} role="complementary" aria-label="Walkthrough controls">
      <Link className={styles.back} href="/walkthrough">
        ← Walkthrough index
      </Link>
    </div>
  );
}
