import type { WishStore } from "@/lib/db/store";
import { verifyDeepLinkToken } from "./tokens";

/**
 * Deep-link redemption (spec D3/D6 seam): the ritual page's server side
 * calls this with the token from a nightly email link. A valid, unused,
 * unexpired token authenticates the participant and opens that night's
 * ritual; anything else lands on the magic-link fallback.
 */

export type Redemption =
  | { ok: true; participantId: string; night: number }
  | { ok: false; reason: "invalid" | "expired" | "already-used" | "unknown-participant" };

export async function redeemDeepLink(deps: {
  store: WishStore;
  token: string | null;
  now?: Date;
}): Promise<Redemption> {
  if (!deps.token) return { ok: false, reason: "invalid" };
  const now = deps.now ?? new Date();
  const claims = verifyDeepLinkToken(deps.token, now);
  if (!claims) {
    // Expired vs tampered are indistinguishable by design — both land on
    // the same fallback screen with the deck's expired-key line.
    return { ok: false, reason: "expired" };
  }

  const participant = await deps.store.getParticipant(claims.participantId);
  if (!participant) {
    return { ok: false, reason: "unknown-participant" };
  }

  // Night 0 is the magic-link fallback's claim: it establishes the
  // session and has no per-night send_log row to claim. Its 48-hour
  // expiry is the use limit; the participant can always re-request a key.
  if (claims.night === 0) {
    return { ok: true, participantId: claims.participantId, night: 0 };
  }

  // Single use: the atomic claim. A second click — same device, second
  // device, forwarded email — loses the claim and falls back.
  const won = await deps.store.markDeepLinkUsed(
    claims.participantId,
    claims.night,
    now,
  );
  if (!won) {
    return { ok: false, reason: "already-used" };
  }
  return { ok: true, participantId: claims.participantId, night: claims.night };
}
