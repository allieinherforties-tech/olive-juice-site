import { NextResponse } from "next/server";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import { verifyCalendarToken } from "@/lib/email/tokens";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth/session";
import { buildRitualIcs, ICS_FILENAME } from "@/lib/calendar";
import { calendarFallbackHtml } from "@/lib/calendarFallback";

/**
 * The optional calendar add's download (Allie's approved upgrade):
 * GET with a participant's calendar token answers the 13-night .ics —
 * nights 1–12's burns and night 13's reveal, floating 8pm local times,
 * a popup alarm on each — as a text/calendar attachment.
 *
 * The token is the same HMAC family the email links use, but it never
 * expires and never consumes: the download is re-offered for the
 * ritual's whole life, and a Dec 30 calendar click must still land.
 * Anything invalid — malformed, tampered, wrong namespace — is 404,
 * the same screen the deep links fall back to (surface 11, rendered
 * server-side into a minimal shell), with no oracle about which part
 * failed.
 *
 * Prod-safety guards ride with the other API routes: without a
 * DATABASE_URL the route 500s exactly like unsubscribe; there is no
 * send path here, so SENDING_ENABLED has nothing to gate.
 */

/**
 * The deep links' fallback screen (surface 11) as a standalone HTML
 * response. The route cannot redirect to /ritual — the download
 * attribute means the browser treats any redirect as the file — so the
 * screen renders here, in the app's own dark-sky palette.
 */
function fallbackResponse(): NextResponse {
  return new NextResponse(calendarFallbackHtml(), {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(request: Request): Promise<NextResponse> {
  // Two keys to the same door: the session cookie (the jar screens'
  // affordance link — the participant is logged in on this device by
  // definition) or the calendar token (email/bookmark use, never
  // expires, never consumes). Same 404 either way, no oracle.
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const session = verifySessionToken(
    request.headers
      .get("cookie")
      ?.split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
      ?.slice(SESSION_COOKIE.length + 1),
  );
  const claims = token
    ? verifyCalendarToken(token)
    : session
      ? { participantId: session.participantId }
      : null;
  if (!claims) {
    return fallbackResponse();
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured" },
      { status: 500 },
    );
  }

  // The token names the participant; the store confirms the account is
  // alive (a deleted participant's token must not mint a calendar).
  const store = new PostgresWishStore(databaseUrl);
  try {
    const participant = await store.getParticipant(claims.participantId);
    if (!participant) {
      return fallbackResponse();
    }
  } finally {
    await store.close();
  }

  // The entry URL, not a magic-link token: deep links die in 48 hours
  // and a Dec 30 calendar link would be dead. /ritual is the request-link
  // landing page — a still-authed device redirects straight into the
  // ritual; an expired one shows the one-field key request.
  const entryUrl = (
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : new URL(request.url).origin)
  ).replace(/\/$/, "") + "/ritual";

  const ics = buildRitualIcs(entryUrl);
  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${ICS_FILENAME}"`,
      "Cache-Control": "no-store",
    },
  });
}
