import { NextResponse } from "next/server";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import { runNightlySends } from "@/lib/email/engine";
import { transportFromEnv } from "@/lib/email/transport";

/**
 * The hourly Vercel cron entry (spec D6). Each run evaluates every
 * participant and sends only to those whose local clock is in the 8pm
 * hour — per-timezone scheduling without per-zone cron entries.
 *
 * Gate check #2 (the engine holds check #1): even with the engine's own
 * gate bypassed by a bug, this route refuses to run the engine while
 * SENDING_ENABLED is false. The flag ships false.
 */

function baseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  // Vercel's cron calls this with the CRON_SECRET bearer token; the check
  // keeps the route from being fired by anyone on the public internet.
  // Fail closed: an unset CRON_SECRET would otherwise make this check
  // vanish, so an unauthenticated caller must never reach the engine.
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json(
      {
        error: secret
          ? "unauthorized"
          : "server misconfigured: CRON_SECRET is not set",
      },
      { status: secret ? 401 : 503 },
    );
  }

  if (process.env.SENDING_ENABLED !== "true") {
    return NextResponse.json({
      sendingEnabled: false,
      message: "sending is disabled; nothing was sent",
    });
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
    const result = await runNightlySends({
      store,
      transport: transportFromEnv(),
      baseUrl: baseUrl(),
    });
    return NextResponse.json(result);
  } finally {
    await store.close();
  }
}
