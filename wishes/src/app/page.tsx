import { cookies } from "next/headers";
import RitualApp from "@/components/RitualApp";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { createCalendarToken } from "@/lib/email/tokens";

// Per-request evaluation: BURN_PREVIEW is read from the runtime environment
// on every render, never baked at build time. force-dynamic guarantees a
// static prerender cannot freeze the staging value into production HTML.
export const dynamic = "force-dynamic";

/**
 * The ritual journey, gated behind the staging-only burn preview flag.
 *
 * BURN_PREVIEW=1 is set on the staging project (13-wishes.vercel.app) and
 * MUST stay absent from every production config. Fail-closed: when the
 * variable is missing or holds anything but "1", `previewEnabled` is false,
 * the ?night clock override is never read, and the preview bar never mounts
 * — the page behaves exactly as production did before the preview existed.
 *
 * The participant's calendar token (OD-9) is minted here — the one place
 * that knows the participant before anything renders — from the session
 * cookie's HMAC verification alone (no store round trip). The sealed
 * screens' download links carry it so a cookie-less in-app webview still
 * lands; off a session it is null and the links keep the session href.
 */
export default async function Page() {
  const cookieStore = await cookies();
  const session = verifySessionToken(
    cookieStore.get(SESSION_COOKIE)?.value,
  );
  const calendarToken = session
    ? createCalendarToken(session.participantId)
    : null;
  return (
    <RitualApp
      previewEnabled={process.env.BURN_PREVIEW === "1"}
      calendarToken={calendarToken}
    />
  );
}
