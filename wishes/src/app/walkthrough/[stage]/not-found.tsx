import Link from "next/link";
import welcomeStyles from "@/components/WelcomeScreen.module.css";

/**
 * The walkthrough's own 404: an unknown stage id (or a closed gate — the
 * walkthrough fails closed without BURN_PREVIEW=1) renders this styled
 * screen instead of the framework's default. The index link returns to
 * the tour; on a staging project without the flag the index 404s the
 * same way, fail closed all the way down.
 */
export default function WalkthroughNotFound() {
  return (
    <main className={welcomeStyles.welcome}>
      <h1 className={welcomeStyles.headline}>This page isn’t part of the ritual.</h1>
      <p className={welcomeStyles.firstFire}>
        The address points at a screen the walkthrough doesn’t render.
      </p>
      <Link href="/walkthrough" className="btn-gold">
        ← Walkthrough index
      </Link>
    </main>
  );
}
