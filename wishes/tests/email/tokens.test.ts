import { describe, expect, it } from "vitest";
import {
  createDeepLinkToken,
  createUnsubscribeToken,
  signTokenBody,
  verifyDeepLinkToken,
  verifyUnsubscribeToken,
} from "@/lib/email/tokens";

/**
 * Deep-link and unsubscribe token tests (spec D3/D6): 48-hour expiry,
 * tamper rejection, and the night-0 fallback claim.
 */

const NOW = new Date("2026-12-21T20:00:00Z");
const PARTICIPANT = "0f7d2c5e-1111-4222-8333-444455556666";

describe("deep-link tokens", () => {
  it("round-trips the claims", () => {
    const token = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 3 },
      NOW,
    );
    expect(verifyDeepLinkToken(token, NOW)).toEqual({
      participantId: PARTICIPANT,
      night: 3,
    });
  });

  it("accepts the token throughout its 48-hour life", () => {
    const token = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 1 },
      NOW,
    );
    const at47h = new Date(NOW.getTime() + 47 * 60 * 60 * 1000);
    expect(verifyDeepLinkToken(token, at47h)).not.toBeNull();
  });

  it("rejects the token past 48 hours", () => {
    const token = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 1 },
      NOW,
    );
    const at49h = new Date(NOW.getTime() + 49 * 60 * 60 * 1000);
    expect(verifyDeepLinkToken(token, at49h)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 1 },
      NOW,
    );
    // Flip the night claim inside the body; the signature no longer fits.
    const [body, sig] = token.split(".");
    const decoded = Buffer.from(body, "base64url")
      .toString("utf8")
      .replace(".1.", ".2.");
    const forged = `${Buffer.from(decoded).toString("base64url")}.${sig}`;
    expect(verifyDeepLinkToken(forged, NOW)).toBeNull();
  });

  it("rejects garbage and empty tokens", () => {
    expect(verifyDeepLinkToken("", NOW)).toBeNull();
    expect(verifyDeepLinkToken("not-a-token", NOW)).toBeNull();
    expect(verifyDeepLinkToken("a.b.c", NOW)).toBeNull();
  });

  it("accepts night 0 as the magic-link fallback claim", () => {
    const token = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 0 },
      NOW,
    );
    expect(verifyDeepLinkToken(token, NOW)).toEqual({
      participantId: PARTICIPANT,
      night: 0,
    });
  });

  it("rejects out-of-range nights", () => {
    // A correctly signed token for night 14 must still be refused: the
    // range check is independent of the signature.
    const body = `${PARTICIPANT}.14.9999999999999`;
    const forged = `${Buffer.from(body).toString("base64url")}.${signTokenBody(body)}`;
    expect(verifyDeepLinkToken(forged, NOW)).toBeNull();
  });
});

describe("unsubscribe tokens", () => {
  it("round-trips the participant id", () => {
    const token = createUnsubscribeToken(PARTICIPANT);
    expect(verifyUnsubscribeToken(token)).toEqual({
      participantId: PARTICIPANT,
    });
  });

  it("rejects a token signed for a different purpose", () => {
    // A deep-link token is not an unsubscribe token even when signed by
    // the same secret.
    const deepLink = createDeepLinkToken(
      { participantId: PARTICIPANT, night: 1 },
      NOW,
    );
    expect(verifyUnsubscribeToken(deepLink)).toBeNull();
  });

  it("rejects tampering", () => {
    // Swap another participant's body in under the original signature.
    const token = createUnsubscribeToken(PARTICIPANT);
    const sig = token.split(".")[1];
    const forgedBody = Buffer.from(
      "unsub.99999999-1111-4222-8333-444455556666",
    ).toString("base64url");
    expect(verifyUnsubscribeToken(`${forgedBody}.${sig}`)).toBeNull();
  });
});

describe("token secret", () => {
  it("throws without a secret", () => {
    const savedKey = process.env.WISH_ENCRYPTION_KEY;
    const savedTokenSecret = process.env.EMAIL_TOKEN_SECRET;
    delete process.env.WISH_ENCRYPTION_KEY;
    delete process.env.EMAIL_TOKEN_SECRET;
    try {
      expect(() => createUnsubscribeToken(PARTICIPANT)).toThrow();
    } finally {
      if (savedKey !== undefined) process.env.WISH_ENCRYPTION_KEY = savedKey;
      if (savedTokenSecret !== undefined)
        process.env.EMAIL_TOKEN_SECRET = savedTokenSecret;
    }
  });

  it("throws with a too-short secret", () => {
    const savedTokenSecret = process.env.EMAIL_TOKEN_SECRET;
    const savedKey = process.env.WISH_ENCRYPTION_KEY;
    delete process.env.EMAIL_TOKEN_SECRET;
    process.env.WISH_ENCRYPTION_KEY = "too-short";
    try {
      expect(() => createUnsubscribeToken(PARTICIPANT)).toThrow();
    } finally {
      if (savedTokenSecret !== undefined)
        process.env.EMAIL_TOKEN_SECRET = savedTokenSecret;
      if (savedKey !== undefined) process.env.WISH_ENCRYPTION_KEY = savedKey;
    }
  });
});
