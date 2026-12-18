import { cookies } from "next/headers";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import type { ParticipantRecord, WishStore } from "@/lib/db/store";
import { redeemDeepLink, type Redemption } from "@/lib/email/redeem";
import {
  SESSION_COOKIE,
  createSessionToken,
  verifySessionToken,
} from "./session";

/**
 * The auth service (spec D3), built on D6's primitives: the deep-link
 * token scheme (email/tokens.ts), its single-use redemption
 * (email/redeem.ts), and its signing secret. D3 adds what D6 left to the
 * auth surface: the device session that keeps a browser logged in for
 * ~30 days, and the session-cookie reads every authed route shares.
 *
 * No passwords, no OAuth, no account screen — email links are the only
 * key. A link that is expired, reused, or malformed lands on the
 * magic-link fallback, which sends a fresh one.
 */

export interface SessionUser {
  participantId: string;
  participant: ParticipantRecord;
}

/**
 * The participant behind the request's session cookie, or null — the
 * caller shows the fallback. One store per call, closed by the caller.
 */
export async function getSessionUser(
  store: WishStore,
): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const verified = verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!verified) return null;
  const participant = await store.getParticipant(verified.participantId);
  if (!participant) return null; // deleted participant: their cookie is dead
  return { participantId: verified.participantId, participant };
}

export type LinkConsumption =
  | {
      ok: true;
      participantId: string;
      sessionToken: string;
      sessionExpiresAt: Date;
    }
  | { ok: false; reason: Extract<Redemption, { ok: false }>["reason"] };

/**
 * Consume a magic-link/deep-link token and mint the device session.
 * Single-use and 48-hour expiry live in D6's redemption; this wraps it
 * with the session issue so a valid link opens the ritual logged in.
 */
export async function consumeLink(
  store: WishStore,
  token: string | null,
  now: Date = new Date(),
): Promise<LinkConsumption> {
  const redemption = await redeemDeepLink({ store, token, now });
  if (!redemption.ok) {
    return { ok: false, reason: redemption.reason };
  }
  const participant = await store.getParticipant(redemption.participantId);
  if (!participant) {
    return { ok: false, reason: "unknown-participant" };
  }
  const session = createSessionToken(redemption.participantId, now);
  return {
    ok: true,
    participantId: redemption.participantId,
    sessionToken: session.token,
    sessionExpiresAt: session.expiresAt,
  };
}

export function newStore(): PostgresWishStore {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
  }
  return new PostgresWishStore(databaseUrl);
}
