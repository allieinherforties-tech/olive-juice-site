import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed deep-link tokens (spec D3/D6 seam): the nightly email's link
 * opens the day's ritual already logged in. Stateless HMAC tokens —
 * participant + night + expiry, signed server-side; no token table.
 *
 * Single use is enforced at redemption: the send_log row for that night
 * records link_used_at (migration 0006), and a second redemption lands on
 * the magic-link fallback. Expiry is 48 hours, per the spec.
 */

const TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

/**
 * The signing secret. EMAIL_TOKEN_SECRET when configured; otherwise it
 * derives from the encryption key so local dev and CI need one fewer env
 * var. Production sets EMAIL_TOKEN_SECRET via the environment.
 */
function tokenSecret(): string {
  const secret = process.env.EMAIL_TOKEN_SECRET ?? process.env.WISH_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) {
    throw new Error(
      "EMAIL_TOKEN_SECRET (or WISH_ENCRYPTION_KEY) must be set to at least 32 characters",
    );
  }
  return secret;
}

function sign(data: string): string {
  return createHmac("sha256", tokenSecret()).update(data).digest("base64url");
}

/** Sign an arbitrary body with the token secret — test seam for forged-input cases. */
export function signTokenBody(body: string): string {
  return sign(body);
}

export interface DeepLinkClaims {
  participantId: string;
  night: number;
}

/** Mint a deep-link token for one participant's one night. */
export function createDeepLinkToken(
  claims: DeepLinkClaims,
  now: Date = new Date(),
): string {
  const expiresAt = now.getTime() + TOKEN_TTL_MS;
  const body = `${claims.participantId}.${claims.night}.${expiresAt}`;
  return `${Buffer.from(body).toString("base64url")}.${sign(body)}`;
}

/**
 * Verify a token. Returns the claims, or null for any tampered, malformed,
 * or expired token — the caller shows the magic-link fallback.
 */
export function verifyDeepLinkToken(
  token: string,
  now: Date = new Date(),
): DeepLinkClaims | null {
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const bodyB64 = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  let body: string;
  try {
    body = Buffer.from(bodyB64, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = sign(body);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const parts = body.split(".");
  if (parts.length !== 3) return null;
  const [participantId, nightRaw, expiresRaw] = parts;
  const night = Number(nightRaw);
  const expiresAt = Number(expiresRaw);
  if (
    !participantId ||
    !Number.isInteger(night) ||
    // Night 0 is the magic-link fallback's claim: open the ritual without
    // a specific night. Nights 1–13 are the nightly deep links.
    night < 0 ||
    night > 13 ||
    !Number.isFinite(expiresAt)
  ) {
    return null;
  }
  if (now.getTime() > expiresAt) return null;
  return { participantId, night };
}

/** The unsubscribe token: participant id only, same signing scheme. */
export function createUnsubscribeToken(participantId: string): string {
  const body = `unsub.${participantId}`;
  return `${Buffer.from(body).toString("base64url")}.${sign(body)}`;
}

/** Verify an unsubscribe token; null when tampered or malformed. */
export function verifyUnsubscribeToken(
  token: string,
): { participantId: string } | null {
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  let body: string;
  try {
    body = Buffer.from(token.slice(0, dot), "base64url").toString("utf8");
  } catch {
    return null;
  }
  const a = Buffer.from(token.slice(dot + 1));
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (!body.startsWith("unsub.")) return null;
  const participantId = body.slice("unsub.".length);
  return participantId ? { participantId } : null;
}

/**
 * The calendar-add token (spec D3, the optional .ics download): same
 * signing scheme, but NO expiry and NO redemption row — the calendar
 * download is re-offered for the ritual's whole life (a Dec 30 calendar
 * link must still work), so the token carries just the participant id
 * under the `cal.` body prefix, disjoint from the deep-link and
 * unsubscribe namespaces.
 */
export function createCalendarToken(participantId: string): string {
  const body = `cal.${participantId}`;
  return `${Buffer.from(body).toString("base64url")}.${sign(body)}`;
}

/** Verify a calendar token; null when tampered or malformed. */
export function verifyCalendarToken(
  token: string,
): { participantId: string } | null {
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  let body: string;
  try {
    body = Buffer.from(token.slice(0, dot), "base64url").toString("utf8");
  } catch {
    return null;
  }
  const a = Buffer.from(token.slice(dot + 1));
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (!body.startsWith("cal.")) return null;
  const participantId = body.slice("cal.".length);
  return participantId ? { participantId } : null;
}
