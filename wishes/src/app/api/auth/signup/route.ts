import { NextResponse } from "next/server";
import { newStore } from "@/lib/auth/service";
import { SIGNUP } from "@/lib/copy";
import { renderMagicLinkEmail } from "@/lib/email/templates";
import { createDeepLinkToken, createUnsubscribeToken } from "@/lib/email/tokens";
import { transportFromEnv } from "@/lib/email/transport";

/**
 * The signup endpoint (spec D3): the welcome screen's "Begin the ritual"
 * submit (combined page, Dec 20).
 * Creates the auth identity and participant (keyed by the auth id — the
 * D2 seam), then sends the signup key: a night-0 magic-link token, D6's
 * template, D6's transport. Like every send path it is gated behind
 * SENDING_ENABLED; the flag ships false and only Allie's gate-3 approval
 * flips it.
 *
 * Staging-preview seam (spec gate 2): with RITUAL_PREVIEW_LINKS=true, the
 * response carries the magic link so the ritual is walkthrough-able
 * before Resend exists. The variable is set only on the staging deploy —
 * never in production, where responses never contain links.
 */

/** Coarse city key until D5's IP resolution lands; Big Sky is the fallback. */
const CITY_KEY_PLACEHOLDER = "unknown";

export async function POST(request: Request): Promise<NextResponse> {
  let firstName: string | null = null;
  let email: string | null = null;
  let timezone: string | null = null;
  let cityKey: string | null = null;
  try {
    const body = (await request.json()) as {
      firstName?: string;
      email?: string;
      timezone?: string;
      cityKey?: string;
    };
    firstName =
      typeof body.firstName === "string" && body.firstName.trim()
        ? body.firstName.trim().slice(0, 80)
        : null;
    email = typeof body.email === "string" ? body.email.trim() : null;
    // The browser reports its own zone; the server never guesses one.
    timezone =
      typeof body.timezone === "string" && body.timezone
        ? body.timezone.slice(0, 64)
        : null;
    // Coarse city key from /api/city (spec D5): validated loosely — it is
    // a display key, never an identity — and capped to keep the column sane.
    cityKey =
      typeof body.cityKey === "string" && body.cityKey.trim()
        ? body.cityKey.trim().slice(0, 64)
        : null;
  } catch {
    // fall through to the validation response
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: SIGNUP.emailLabel }, { status: 400 });
  }

  const store = newStore();
  try {
    const authId = await store.ensureAuthUser(email);
    const participant = await store.upsertParticipant({
      id: authId,
      email,
      firstName,
      timezone: timezone ?? "UTC",
      cityKey: cityKey ?? CITY_KEY_PLACEHOLDER,
    });

    const token = createDeepLinkToken(
      { participantId: participant.id, night: 0 },
      new Date(),
    );
    if (process.env.SENDING_ENABLED !== "true") {
      // The gate (spec invariant): ships false. Nothing sends. On staging
      // (RITUAL_PREVIEW_LINKS=true) the link rides the response instead so
      // gate-2 review can walk the full flow without Resend.
      const preview =
        process.env.RITUAL_PREVIEW_LINKS === "true"
          ? { previewLink: magicLinkUrl(request, token) }
          : {};
      return NextResponse.json({ sent: false, ...preview });
    }
    const rendered = renderMagicLinkEmail({
      links: {
        baseUrl: baseUrl(request),
        deepLinkToken: token,
        unsubscribeToken: createUnsubscribeToken(participant.id),
      },
    });
    await transportFromEnv().send({
      to: participant.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    return NextResponse.json({ sent: true });
  } catch (error) {
    // A store failure (DB hiccup, Supabase blip) must not escape as a raw
    // 500 with no JSON body — the welcome screen keys its inline alert off
    // the non-ok status. Log the real cause; return the failure shape.
    console.error("Signup failed", error);
    return NextResponse.json({ error: SIGNUP.emailLabel }, { status: 500 });
  } finally {
    await store.close();
  }
}

function magicLinkUrl(request: Request, token: string): string {
  return `${baseUrl(request)}/api/auth/consume?token=${encodeURIComponent(token)}`;
}

function baseUrl(request: Request): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : new URL(request.url).origin)
  );
}
