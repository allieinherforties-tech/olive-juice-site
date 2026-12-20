import Link from "next/link";
import welcomeStyles from "@/components/WelcomeScreen.module.css";

/**
 * Catch-all 404 for the app: a bad address renders the same night-sky
 * register as the rest of the ritual instead of the framework's default
 * white page. The way back is the Door — the ritual's only real entrance.
 */
export default function NotFound() {
  return (
    <main className={welcomeStyles.welcome}>
      <h1 className={welcomeStyles.headline}>This page isn’t part of the ritual.</h1>
      <p className={welcomeStyles.firstFire}>
        The address points at nothing here. Your jar, if you have one, is
        exactly where you left it.
      </p>
      <Link href="/" className="btn-gold">
        Back to the ritual
      </Link>
    </main>
  );
}
