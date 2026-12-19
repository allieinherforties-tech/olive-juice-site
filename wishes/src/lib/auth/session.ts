import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Device sessions (spec D3): after a valid deep link or signup link is
 * consumed, the browser holds an httpOnly cookie that keeps it logged in
 * for ~30 days. Stateless HMAC tokens — the same scheme as the email
 * deep links (email/tokens.ts), same secret source, so the deployment
 * keeps exactly one signing secret and one expiry regime per token kind.
 *
 * Sessions are never stored server-side: validity is the signature plus
 * the embedded expiry. "Log out everywhere" is the one-tap deletion
 * endpoint, which removes the participant entirely.
 */

/** Device sessions persist about 30 days (spec D3). */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const SESSION_COOKIE = "wishes13_session";

/**
 * The signing secret. Same precedence as email/tokens.ts: EMAIL_TOKEN_SECRET
 * when configured, else the encryption key so local dev and CI need one
 * fewer env var. Production sets EMAIL_TOKEN_SECRET via the environment.
 */
function sessionSecret(): string {
  const secret = process.env.EMAIL_TOKEN_SECRET ?? process.env.WISH_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) {
    throw new Error(
      "EMAIL_TOKEN_SECRET (or WISH_ENCRYPTION_KEY) must be set to at least 32 characters",
    );
  }
  return secret;
}

function sign(data: string): string {
  return createHmac("sha256", sessionSecret()).update(data).digest("base64url");
}

/** Sign an arbitrary body with the token secret — test seam for forged-input cases. */
export function signSessionBody(body: string): string {
  return sign(body);
}

/**
 * Mint a session token. The nonce makes every session value unique even
 * for the same participant in the same millisecond (two devices, two tabs,
 * a re-login), so a cookie can never be replayed across devices.
 */
export function createSessionToken(
  participantId: string,
  now: Date = new Date(),
): { token: string; expiresAt: Date } {
  const expiresAt = now.getTime() + SESSION_TTL_MS;
  const body = `sess.${participantId}.${now.getTime()}.${randomBytes(12).toString("base64url")}.${expiresAt}`;
  return {
    token: `${Buffer.from(body).toString("base64url")}.${sign(body)}`,
    expiresAt: new Date(expiresAt),
  };
}

/**
 * Verify a session token: signature, shape, and expiry. Returns the
 * participant id, or null for anything invalid or expired — the caller
 * shows the magic-link fallback.
 */
export function verifySessionToken(
  token: string | undefined | null,
  now: Date = new Date(),
): { participantId: string } | null {
  if (!token) return null;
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
  if (parts.length !== 5 || parts[0] !== "sess") return null;
  const participantId = parts[1];
  const expiresAt = Number(parts[4]);
  if (
    !participantId ||
    !Number.isFinite(expiresAt) ||
    now.getTime() > expiresAt
  ) {
    return null;
  }
  return { participantId };
}
