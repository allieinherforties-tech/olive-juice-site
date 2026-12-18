import { NextResponse } from "next/server";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import { verifyUnsubscribeToken } from "@/lib/email/tokens";

/**
 * Unsubscribe (spec D6): the email footer's "Stop the nightly emails"
 * link lands here with a signed token. Pauses that participant's sends —
 * wishes, stars, and send history are untouched. Re-subscribing is a
 * data-layer call (setUnsubscribedAt(null)); the ritual page stays
 * reachable by magic link either way.
 */

export async function GET(request: Request): Promise<NextResponse> {
  const token = new URL(request.url).searchParams.get("token");
  const claims = token ? verifyUnsubscribeToken(token) : null;
  if (!claims) {
    return NextResponse.json({ error: "invalid token" }, { status: 400 });
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured" },
      { status: 500 },
    );
  }

  const store = new PostgresWishStore(databaseUrl);
  try {
    await store.setUnsubscribedAt(claims.participantId, new Date());
  } finally {
    await store.close();
  }

  // Plain confirmation page; no data beyond the ok.
  return NextResponse.json({ ok: true, message: "Nightly emails stopped." });
}
