import { describe, expect, it } from "vitest";
import {
  SESSION_TTL_MS,
  createSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";

/**
 * Device-session tests (spec D3): ~30-day persistence, signature and
 * expiry enforcement, tamper rejection.
 */

const NOW = new Date("2026-12-21T20:00:00Z");
const PARTICIPANT = "0f7d2c5e-1111-4222-8333-444455556666";

describe("device session tokens", () => {
  it("round-trips the participant id", () => {
    const { token } = createSessionToken(PARTICIPANT, NOW);
    const verified = verifySessionToken(token, NOW);
    expect(verified).toEqual({ participantId: PARTICIPANT });
  });

  it("persists ~30 days: valid at 30 days minus a second", () => {
    const { token } = createSessionToken(PARTICIPANT, NOW);
    const almostMonthLater = new Date(NOW.getTime() + SESSION_TTL_MS - 1000);
    expect(verifySessionToken(token, almostMonthLater)).toEqual({
      participantId: PARTICIPANT,
    });
  });

  it("expires after 30 days", () => {
    const { token } = createSessionToken(PARTICIPANT, NOW);
    const pastMonth = new Date(NOW.getTime() + SESSION_TTL_MS + 1000);
    expect(verifySessionToken(token, pastMonth)).toBeNull();
  });

  it("mints unique tokens for the same participant (device isolation)", () => {
    const a = createSessionToken(PARTICIPANT, NOW).token;
    const b = createSessionToken(PARTICIPANT, NOW).token;
    expect(a).not.toBe(b);
  });

  it("rejects a tampered payload", () => {
    const { token } = createSessionToken(PARTICIPANT, NOW);
    const [body, sig] = token.split(".");
    const decoded = Buffer.from(body, "base64url").toString("utf8");
    const forged = Buffer.from(
      decoded.replace(PARTICIPANT, "11111111-2222-4333-8444-555566667777"),
    ).toString("base64url");
    expect(verifySessionToken(`${forged}.${sig}`, NOW)).toBeNull();
  });

  it("rejects a signature copied from a different session", () => {
    const legit = createSessionToken(PARTICIPANT, NOW);
    const other = createSessionToken(PARTICIPANT, NOW);
    // Swap bodies between two valid tokens: signatures no longer match.
    expect(verifySessionToken(`${other.token.split(".")[0]}.${legit.token.split(".")[1]}`, NOW)).toBeNull();
  });

  it("rejects garbage and empty tokens", () => {
    expect(verifySessionToken(null, NOW)).toBeNull();
    expect(verifySessionToken(undefined, NOW)).toBeNull();
    expect(verifySessionToken("", NOW)).toBeNull();
    expect(verifySessionToken("garbage", NOW)).toBeNull();
    expect(verifySessionToken("a.b.c.d", NOW)).toBeNull();
  });
});
