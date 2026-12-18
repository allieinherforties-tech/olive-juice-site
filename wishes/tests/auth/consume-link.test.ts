import { describe, expect, it } from "vitest";
import { FakeWishStore, fakeParticipant } from "../email/fake-store";
import { consumeLink } from "@/lib/auth/service";
import { createDeepLinkToken } from "@/lib/email/tokens";

/**
 * Link-consumption tests (spec D3): single-use enforced, 48-hour expiry,
 * and the 30-day session issued on success. Single-use and expiry live in
 * D6's redemption; these tests pin the auth surface to those guarantees.
 */

const NOW = new Date("2026-12-21T20:00:00Z");
const PARTICIPANT = "0f7d2c5e-1111-4222-8333-444455556666";

function tokenFor(night: number, now: Date = NOW): string {
  return createDeepLinkToken({ participantId: PARTICIPANT, night }, now);
}

async function storeWithParticipant(): Promise<FakeWishStore> {
  const store = new FakeWishStore();
  await store.upsertParticipant(fakeParticipant({ id: PARTICIPANT }));
  return store;
}

describe("link consumption", () => {
  it("consumes a valid nightly link and issues a ~30-day session", async () => {
    const store = await storeWithParticipant();
    const result = await consumeLink(store, tokenFor(3), NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.participantId).toBe(PARTICIPANT);
      const ttl = result.sessionExpiresAt.getTime() - NOW.getTime();
      // 30 days within an hour of tolerance.
      expect(ttl).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
      expect(ttl).toBeLessThanOrEqual(30 * 24 * 60 * 60 * 1000);
    }
  });

  it("enforces single use: the second click lands on the fallback", async () => {
    const store = await storeWithParticipant();
    const token = tokenFor(3);
    const first = await consumeLink(store, token, NOW);
    expect(first.ok).toBe(true);
    const second = await consumeLink(store, token, NOW);
    expect(second).toEqual({ ok: false, reason: "already-used" });
  });

  it("sends an expired token to the fallback (48-hour expiry)", async () => {
    const store = await storeWithParticipant();
    // Minted 49 hours ago.
    const stale = tokenFor(3, new Date(NOW.getTime() - 49 * 60 * 60 * 1000));
    const result = await consumeLink(store, stale, NOW);
    expect(result).toEqual({ ok: false, reason: "expired" });
  });

  it("consumes a token inside its 48-hour life", async () => {
    const store = await storeWithParticipant();
    const fresh = tokenFor(3, new Date(NOW.getTime() - 47 * 60 * 60 * 1000));
    const result = await consumeLink(store, fresh, NOW);
    expect(result.ok).toBe(true);
  });

  it("consumes the fallback's night-0 key and issues a session", async () => {
    const store = await storeWithParticipant();
    const result = await consumeLink(store, tokenFor(0), NOW);
    expect(result.ok).toBe(true);
  });

  it("rejects a token for an unknown participant", async () => {
    const store = new FakeWishStore(); // no participant row
    const result = await consumeLink(store, tokenFor(3), NOW);
    expect(result.ok).toBe(false);
  });

  it("rejects garbage and missing tokens", async () => {
    const store = await storeWithParticipant();
    expect((await consumeLink(store, null, NOW)).ok).toBe(false);
    expect((await consumeLink(store, "garbage", NOW)).ok).toBe(false);
  });
});
