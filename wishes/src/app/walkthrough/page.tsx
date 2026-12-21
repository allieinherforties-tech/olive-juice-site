import Link from "next/link";
import { notFound } from "next/navigation";
import {
  WALKTHROUGH_STAGES,
  nightGallery,
  walkthroughEnabled,
} from "@/lib/walkthrough";

// Per-request evaluation, exactly like the burn preview (PR #43): the env
// var is read at render time, and force-dynamic keeps a prerender from
// freezing staging's flag into production HTML.
export const dynamic = "force-dynamic";

/**
 * The walkthrough index — every screen of the app as a jump link, in tour
 * order. Same staging gate as the burn preview: BURN_PREVIEW=1 is set on
 * the staging project only, and without it this route 404s (fail closed).
 */
export default function WalkthroughIndex() {
  if (!walkthroughEnabled(process.env.BURN_PREVIEW)) notFound();

  return (
    <main className="welcome">
      <h1 className="headline">Walkthrough</h1>
      <p className="explanation">
        Staging only — this page does not exist in production. Each link
        renders a screen of the ritual with a synthetic preview
        participant; submitting, saving, or burning here changes nothing.
      </p>
      <ol className="remaining" style={{ textAlign: "left", maxWidth: "34rem" }}>
        {WALKTHROUGH_STAGES.map((stage) => (
          <li key={stage.id} style={{ marginBlock: "0.6rem" }}>
            {stage.available ? (
              <Link href={`/walkthrough/${stage.id}`}>{stage.title}</Link>
            ) : (
              <span style={{ opacity: 0.5 }}>
                {stage.title} — {stage.note}
              </span>
            )}
            {stage.available ? (
              <span style={{ display: "block", opacity: 0.7 }}>{stage.note}</span>
            ) : null}
          </li>
        ))}
      </ol>
      <h2 className="headline" style={{ fontSize: "1.4rem" }}>
        Every night, 0–13
      </h2>
      <p className="explanation">
        The whole arc in one list — any night of the ritual renders here
        without signing up. Nights 1–12 have an opener (tap to burn) and an
        after-burn pin.
      </p>
      <ol className="remaining" style={{ textAlign: "left", maxWidth: "34rem" }}>
        {nightGallery().map((row) =>
          row.links.map((link) => (
            <li key={link.href} style={{ marginBlock: "0.6rem" }}>
              <Link href={link.href}>{link.title}</Link>
              <span style={{ display: "block", opacity: 0.7 }}>{link.note}</span>
            </li>
          )),
        )}
      </ol>
      <p className="remaining">
        <Link href="/">Open the real flow →</Link>
      </p>
    </main>
  );
}
