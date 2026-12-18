import { NextResponse } from "next/server";
import { consumeLink, newStore } from "@/lib/auth/service";
import { SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth/session";
import { MAGIC_LINK } from "@/lib/copy";
import { sendMagicLinkEmail } from "@/lib/email/magic-link";
import { transportFromEnv } from "@/lib/email/transport";

/**
 * The link-click endpoint (spec D3): every email link — signup, fallback,
 * or nightly deep link — lands here with its token. A valid, unused,
 * unexpired token is consumed (D6's single-use redemption) and the
 * browser leaves with a 30-day session cookie, redirected into the
 * ritual. Anything else lands on the fallback with the deck's stale-key
 * line and the one-field form to send a fresh key.
 */

function fallbackDestination(request: Request): string {
  const url = new URL("/ritual", request.url);
  url.searchParams.set("auth", "stale-key");
  return url.toString();
}

export async function GET(request: Request): Promise<NextResponse> {
  const token = new URL(request.url).searchParams.get("token");
  const store = newStore();
  try {
    const consumption = await consumeLink(store, token);
    if (!consumption.ok) {
      // expired, reused, malformed, or unknown participant: same screen,
      // same warmth — the deck's ERROR state followed by the fallback.
      return NextResponse.redirect(fallbackDestination(request));
    }
    const destination = new URL("/ritual", request.url);
    destination.searchParams.delete("token");
    const response = NextResponse.redirect(destination);
    response.cookies.set(SESSION_COOKIE, consumption.sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
    return response;
  } finally {
    await store.close();
  }
}

/** The fallback screen's send: a fresh key for the submitted email. */
export async function POST(request: Request): Promise<NextResponse> {
  let email: string | null = null;
  try {
    const body = (await request.json()) as { email?: string };
    email = typeof body.email === "string" ? body.email.trim() : null;
  } catch {
    // fall through to the validation response
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: MAGIC_LINK.prompt }, { status: 400 });
  }

  const store = newStore();
  try {
    const result = await sendMagicLinkEmail({
      store,
      transport: transportFromEnv(),
      baseUrl: baseUrl(request),
      email,
    });
    // Identical response whether or not the address is registered: the
    // endpoint must not become a registration oracle (D6's own rule).
    void result;
    return NextResponse.json({ sent: true });
  } finally {
    await store.close();
  }
}

function baseUrl(request: Request): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : new URL(request.url).origin)
  );
}
