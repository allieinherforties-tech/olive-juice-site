import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, PUT } from "@/app/api/ritual/route";
import { createSessionToken } from "@/lib/auth/session";
import type { PostgresWishStore } from "@/lib/db/postgres-store";
import type { ParticipantRecord, WishRecord } from "@/lib/db/store";

/**
 * The OD-7 deletion wall (D1) and the audited delete (D4), at the route
 * seam: without DELETE_ENABLED the endpoint does not exist (404, even for
 * a valid session) and the preview burn-cap lift is refused; with it, the
 * delete carries the audit entry into the same transaction. The store is
 * a mock — the audit row's survival of the cascade is proven against real
 * Postgres in tests/db/deletionAudit.test.ts.
 */

const PARTICIPANT = "0f7d2c5e-1111-4222-8333-444455556666";
// The session cookie name (SESSION_COOKIE) — spelled out because the
// cookies mock's factory is hoisted above the imports it would need.
const SESSION_COOKIE = "wishes13_session";
const HOST = "wishes.olivejuice.digital";

const mocks = vi.hoisted(() => ({
  sessionToken: { current: null as string | null },
  store: {
    getParticipant: vi.fn(),
    getWishes: vi.fn(),
    getRitualMeta: vi.fn(),
    saveWish: vi.fn(),
    editSealedWish: vi.fn(),
    burnWish: vi.fn(),
    saveRitualMeta: vi.fn(),
    sealWishes: vi.fn(),
    setParticipantCityKey: vi.fn(),
    deleteParticipant: vi.fn(),
    close: vi.fn(async () => undefined),
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === SESSION_COOKIE && mocks.sessionToken.current
        ? { name, value: mocks.sessionToken.current }
        : undefined,
  }),
}));

vi.mock("@/lib/auth/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/service")>();
  return {
    ...actual,
    newStore: () => mocks.store as unknown as PostgresWishStore,
  };
});

const participant: ParticipantRecord = {
  id: PARTICIPANT,
  email: "allie@example.com",
  firstName: "Allie",
  timezone: "UTC",
  cityKey: "big-sky",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  unsubscribedAt: null,
};

const sealedWishes = Array.from({ length: 13 }, (_, i) => ({
  ordinal: i + 1,
  content: `Wish ${i + 1}`,
  status: "sealed",
})) as WishRecord[];

function deleteRequest(): Request {
  return new Request(`https://${HOST}/api/ritual`, { method: "DELETE" });
}

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = {
    WISH_ENCRYPTION_KEY: process.env.WISH_ENCRYPTION_KEY,
    DELETE_ENABLED: process.env.DELETE_ENABLED,
    BURN_PREVIEW: process.env.BURN_PREVIEW,
  };
  process.env.WISH_ENCRYPTION_KEY = "test-secret-key-at-least-32-characters!!";
  mocks.sessionToken.current = createSessionToken(PARTICIPANT, new Date()).token;
  mocks.store.getParticipant.mockResolvedValue(participant);
  mocks.store.deleteParticipant.mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.clearAllMocks();
});

describe("the DELETE wall (OD-7 D1)", () => {
  it("404s without the flag, even with a valid session", async () => {
    delete process.env.DELETE_ENABLED;
    const response = await DELETE(deleteRequest());
    expect(response.status).toBe(404);
    expect(mocks.store.deleteParticipant).not.toHaveBeenCalled();
  });

  it("404s without the flag before the store even opens", async () => {
    delete process.env.DELETE_ENABLED;
    await DELETE(deleteRequest());
    expect(mocks.store.getParticipant).not.toHaveBeenCalled();
    expect(mocks.store.close).not.toHaveBeenCalled();
  });

  it("401s with the flag but no session", async () => {
    process.env.DELETE_ENABLED = "1";
    mocks.sessionToken.current = null;
    const response = await DELETE(deleteRequest());
    expect(response.status).toBe(401);
    expect(mocks.store.deleteParticipant).not.toHaveBeenCalled();
  });

  it("with the flag, deletion proceeds and carries the audit entry", async () => {
    process.env.DELETE_ENABLED = "1";
    const response = await DELETE(deleteRequest());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ deleted: true });
    expect(mocks.store.deleteParticipant).toHaveBeenCalledTimes(1);
    expect(mocks.store.deleteParticipant).toHaveBeenCalledWith(PARTICIPANT, {
      sessionParticipantId: PARTICIPANT,
      host: HOST,
    });
  });
});

describe("the preview burn-cap lift's wall (OD-7 D1)", () => {
  function putRequest(burnedOrdinals: number[]): Request {
    return new Request(`https://${HOST}/api/ritual`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        state: {
          wishes: sealedWishes.map((w) => ({
            ordinal: w.ordinal,
            content: w.content,
          })),
          burnedOrdinals,
          sealedAt: "2026-12-21T20:00:00.000Z",
          revealedOrdinal: null,
          cityKey: null,
        },
      }),
    });
  }

  function stubSealedJar(): void {
    mocks.store.getWishes.mockResolvedValue(sealedWishes);
    mocks.store.getRitualMeta.mockResolvedValue({
      sealedAt: new Date("2026-12-21T20:00:00Z"),
      revealedOrdinal: null,
      beginningEmailSentAt: null,
    });
    mocks.store.burnWish.mockImplementation(
      async (_participantId: string, ordinal: number) =>
        ({
          ordinal,
          content: null,
          status: "burned",
          burnedAt: new Date(),
        }) as WishRecord,
    );
  }

  beforeEach(() => {
    stubSealedJar();
    // Night 1 is lit (the first fire lit at 8pm Dec 21 UTC) — tonight's
    // own wish may burn (cap 1, the PR #95 off-by-one fix); a second
    // burn in the same window is one ahead of the calendar. Same time
    // in both branches.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T00:00:00Z"));
  });

  it("refuses the lift without the flag: a beyond-calendar burn is 409", async () => {
    process.env.BURN_PREVIEW = "1";
    delete process.env.DELETE_ENABLED;
    const response = await PUT(putRequest([1, 2]));
    expect(response.status).toBe(409);
    expect(mocks.store.burnWish).not.toHaveBeenCalled();
  });

  it("lands tonight's own burn without the lift — the PR #95 off-by-one fix", async () => {
    process.env.BURN_PREVIEW = "1";
    delete process.env.DELETE_ENABLED;
    // Night 1's own wish burns in night 1's window: the cap is the
    // nights that have lit (1), not the nights that have closed (0).
    const response = await PUT(putRequest([1]));
    expect(response.status).toBe(200);
    expect(mocks.store.burnWish).toHaveBeenCalledTimes(1);
    expect(mocks.store.burnWish).toHaveBeenCalledWith(PARTICIPANT, 1);
  });

  it("with the flag, staging QA burns the full pile out of calendar order", async () => {
    process.env.BURN_PREVIEW = "1";
    process.env.DELETE_ENABLED = "1";
    const response = await PUT(putRequest([1, 2, 3]));
    expect(response.status).toBe(200);
    expect(mocks.store.burnWish).toHaveBeenCalledTimes(3);
  });
});
