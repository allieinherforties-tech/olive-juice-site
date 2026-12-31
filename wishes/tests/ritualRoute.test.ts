import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/ritual/route";
import { createSessionToken } from "@/lib/auth/session";
import { BURN_ORDER, BURN_NIGHTS } from "@/lib/ritual";
import { NIGHT_COUNT } from "@/lib/nights";
import type { PostgresWishStore } from "@/lib/db/postgres-store";
import type { ParticipantRecord, WishRecord } from "@/lib/db/store";

/**
 * The seal-redaction read seam (Allie's Dec 24 report), at the route
 * seam: GET after the seal carries no unburned wish's words — the app
 * itself never re-reads a wish, not even in the network tab — and the
 * keeper's text returns only when the reveal is open. The PUT guards
 * compare against the UNREDACTED truth, so a pre-redaction client's
 * full content and a redacted client's empty mirror both pass, while a
 * crafted rewrite still 409s. The store is a mock — the same seam the
 * deletion tests use.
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

function storedWishes(burnedSoFar: readonly number[]): WishRecord[] {
  return Array.from({ length: NIGHT_COUNT }, (_, i) => {
    const ordinal = i + 1;
    const burned = burnedSoFar.includes(ordinal);
    return {
      ordinal,
      content: burned ? null : `Wish ${ordinal}`,
      // The keeper is a sealed slip like any other — it never burns and
      // no code path ever flips it to "kept" (verified across the app).
      status: burned ? ("burned" as const) : ("sealed" as const),
      burnedAt: burned ? new Date("2026-12-22T20:00:00Z") : null,
    };
  });
}

const meta = {
  sealedAt: new Date("2026-12-21T20:00:00Z"),
  revealedOrdinal: null,
  revealViewedAt: null as Date | null,
};

function putRequest(state: Record<string, unknown>): Request {
  return new Request(`https://${HOST}/api/ritual`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ state }),
  });
}

/** The sealed-state PUT body a client sends: every ordinal with the
 *  content chosen per test, plus the burns it claims. */
function putState(
  contents: (w: WishRecord) => string,
  burnedOrdinals: number[] = [],
): Record<string, unknown> {
  const wishes = storedWishes([]).map((w) => ({
    ordinal: w.ordinal,
    content: contents(w),
  }));
  return {
    wishes,
    burnedOrdinals,
    sealedAt: meta.sealedAt.toISOString(),
    revealedOrdinal: null,
    cityKey: "big-sky",
  };
}

function serveSealedJar(burnedSoFar: readonly number[] = []): void {
  mocks.store.getParticipant.mockResolvedValue(participant);
  mocks.store.getWishes.mockResolvedValue(storedWishes(burnedSoFar));
  mocks.store.getRitualMeta.mockResolvedValue({ ...meta });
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
  mocks.store.burnWish.mockResolvedValue(undefined);
  mocks.store.editSealedWish.mockResolvedValue(undefined);
  // Night 4 in UTC (2026-12-24 past 8pm): the ritual is live, three
  // burns owed — the mid-ritual state the bug report came from.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-24T21:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.clearAllMocks();
});

describe("GET after the seal (seal redaction, Dec 24)", () => {
  it("never carries an unburned wish's content — every slip redacted", async () => {
    serveSealedJar();
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    for (const wish of body.state.wishes) {
      expect(wish.content).toBe("");
    }
  });

  it("mid-ritual: burned slots stay empty and the unburned pile carries no words", async () => {
    serveSealedJar(BURN_ORDER.slice(0, 3));
    const response = await GET();
    const body = (await response.json()) as {
      state: {
        wishes: Array<{ ordinal: number; content: string; status: string }>;
        burnedOrdinals: number[];
      };
    };
    // The route reports burns ascending, not in burn order.
    expect(body.state.burnedOrdinals).toEqual(
      [...BURN_ORDER.slice(0, 3)].sort((a, b) => a - b),
    );
    for (const wish of body.state.wishes) {
      expect(wish.content).toBe("");
    }
  });

  it("serves the keeper's full text on night 12 — local Jan 1 at 8pm — with twelve burns", async () => {
    serveSealedJar(BURN_ORDER);
    // Allie's Dec 31 spec change: night 12 lights at 8pm local Jan 1 —
    // the keepsake's live moment. The same session that lands the
    // twelfth burn reads the keeper from this response.
    vi.setSystemTime(new Date("2027-01-01T21:00:00Z"));
    const response = await GET();
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    const keeper = body.state.wishes.find((w) => w.ordinal === NIGHT_COUNT);
    expect(keeper?.content).toBe("Wish 13");
    for (const wish of body.state.wishes) {
      if (wish.ordinal !== NIGHT_COUNT) expect(wish.content).toBe("");
    }
    // The read receipt stamps on the same response — the reveal screen
    // is what renders from it (Allie's Dec 31 reminder rule).
    expect(mocks.store.saveRitualMeta).toHaveBeenCalledWith(PARTICIPANT, {
      revealViewedAt: expect.any(String),
    });
  });

  it("keeps the keeper sealed before night 12 lights, even with twelve burns", async () => {
    serveSealedJar(BURN_ORDER);
    // Night 11 (Dec 31 past 8pm): 8pm Jan 1 has not arrived — the time
    // gate holds the keepsake closed. (Twelve burns before night 12 is
    // unreachable in production under the calendar cap; the gate must
    // hold regardless.)
    vi.setSystemTime(new Date("2026-12-31T21:00:00Z"));
    const response = await GET();
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    const keeper = body.state.wishes.find((w) => w.ordinal === NIGHT_COUNT);
    expect(keeper?.content).toBe("");
    // Closed reveal: no read receipt.
    expect(mocks.store.saveRitualMeta).not.toHaveBeenCalled();
  });

  it("serves the keeper's full text once the reveal is open — the one exception", async () => {
    serveSealedJar(BURN_ORDER);
    // Night 13 (2027-01-02 past 8pm): stays open after the unlock night.
    vi.setSystemTime(new Date("2027-01-02T21:00:00Z"));
    const response = await GET();
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    const keeper = body.state.wishes.find((w) => w.ordinal === NIGHT_COUNT);
    expect(keeper?.content).toBe("Wish 13");
    for (const wish of body.state.wishes) {
      if (wish.ordinal !== NIGHT_COUNT) expect(wish.content).toBe("");
    }
  });

  it("stamps the read receipt once — a second reveal-open GET never re-stamps", async () => {
    serveSealedJar(BURN_ORDER);
    vi.setSystemTime(new Date("2027-01-01T21:00:00Z"));
    await GET();
    expect(mocks.store.saveRitualMeta).toHaveBeenCalledTimes(1);

    // The marker now set: the store answers with it; no second stamp.
    mocks.store.getRitualMeta.mockResolvedValue({
      ...meta,
      revealViewedAt: new Date("2027-01-01T21:00:30Z"),
    });
    mocks.store.saveRitualMeta.mockClear();
    await GET();
    expect(mocks.store.saveRitualMeta).not.toHaveBeenCalled();
  });

  it("leaves an unsealed jar untouched — the Writing Desk survives a reload", async () => {
    mocks.store.getParticipant.mockResolvedValue(participant);
    mocks.store.getWishes.mockResolvedValue(
      storedWishes([]).slice(0, 2).map((w) => ({
        ...w,
        status: "writing" as const,
      })),
    );
    mocks.store.getRitualMeta.mockResolvedValue({
      sealedAt: null,
      revealedOrdinal: null,
    });
    const response = await GET();
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    expect(body.state.wishes.map((w) => w.content)).toEqual([
      "Wish 1",
      "Wish 2",
    ]);
  });
});

describe("PUT against a sealed jar (the guards read the unredacted truth)", () => {
  it("accepts a pre-redaction client's full-content PUT and lands the burn", async () => {
    serveSealedJar();
    // A tab loaded before the redaction deploy holds full content and
    // sends it back: equal to the stored truth, so no edit, and the
    // burn it owes lands — never a 409 mid-ritual.
    const response = await PUT(
      putRequest(putState((w) => w.content ?? "", [BURN_ORDER[0]])),
    );
    expect(response.status).toBe(200);
    expect(mocks.store.burnWish).toHaveBeenCalledWith(
      PARTICIPANT,
      BURN_ORDER[0],
    );
    expect(mocks.store.editSealedWish).not.toHaveBeenCalled();
    // And the response is redacted like any GET.
    const body = (await response.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    for (const wish of body.state.wishes) {
      expect(wish.content).toBe("");
    }
  });

  it("accepts a redacted client's empty mirror and lands the burn without writing anything", async () => {
    serveSealedJar();
    const response = await PUT(
      putRequest(putState(() => "", [BURN_ORDER[0]])),
    );
    expect(response.status).toBe(200);
    expect(mocks.store.burnWish).toHaveBeenCalledWith(
      PARTICIPANT,
      BURN_ORDER[0],
    );
    expect(mocks.store.editSealedWish).not.toHaveBeenCalled();
  });

  it("still 409s a crafted non-empty rewrite of a sealed slip", async () => {
    // One burn on record: the edit window is closed, so the rewrite is
    // refused outright.
    serveSealedJar([BURN_ORDER[0]]);
    const response = await PUT(
      putRequest(
        putState((w) => (w.ordinal === 2 ? "rewritten" : (w.content ?? ""))),
      ),
    );
    expect(response.status).toBe(409);
    expect(mocks.store.burnWish).not.toHaveBeenCalled();
    expect(mocks.store.editSealedWish).not.toHaveBeenCalled();
  });

  it("within the edit window, an empty echo writes nothing and a real edit rides editSealedWish", async () => {
    serveSealedJar();
    // The window stands (sealed, zero burns): the empty mirror is the
    // redacted GET coming back — skipped, never written over the words.
    const echo = await PUT(putRequest(putState(() => "")));
    expect(echo.status).toBe(200);
    expect(mocks.store.editSealedWish).not.toHaveBeenCalled();

    // A genuine (non-empty) change is the window's whole purpose.
    const genuine = await PUT(
      putRequest(putState((w) => (w.ordinal === 3 ? "Wish 3 — revised" : (w.content ?? "")))),
    );
    expect(genuine.status).toBe(200);
    expect(mocks.store.editSealedWish).toHaveBeenCalledWith(
      PARTICIPANT,
      3,
      "Wish 3 — revised",
    );
  });
});

describe("the reveal gate is the burn count and the local clock", () => {
  it(`keeps the keeper sealed until ${BURN_NIGHTS} burns AND night ${NIGHT_COUNT - 1}`, async () => {
    // Eleven burns on unlock night: the last wish is still owed — the
    // catch-up flow meets the keeper first, never a spoiled keepsake.
    serveSealedJar(BURN_ORDER.slice(0, BURN_NIGHTS - 1));
    vi.setSystemTime(new Date("2027-01-02T21:00:00Z"));
    const eleven = await GET();
    const elevenBody = (await eleven.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    expect(
      elevenBody.state.wishes.find((w) => w.ordinal === NIGHT_COUNT)?.content,
    ).toBe("");

    // Twelve burns on unlock night: the keepsake serves.
    serveSealedJar(BURN_ORDER);
    vi.setSystemTime(new Date("2027-01-01T21:00:00Z"));
    const twelve = await GET();
    const twelveBody = (await twelve.json()) as {
      state: { wishes: Array<{ ordinal: number; content: string }> };
    };
    expect(
      twelveBody.state.wishes.find((w) => w.ordinal === NIGHT_COUNT)?.content,
    ).toBe("Wish 13");
  });
});

describe("the burn cap lets tonight's own wish land (PR #95 off-by-one)", () => {
  it(`accepts the on-pace ${BURN_NIGHTS}th burn during night 12's window — Jan 1 past 8pm`, async () => {
    serveSealedJar(BURN_ORDER.slice(0, BURN_NIGHTS - 1));
    vi.setSystemTime(new Date("2027-01-01T21:00:00Z"));
    const response = await PUT(
      putRequest(
        putState((w) => (w.content ?? ""), [BURN_ORDER[BURN_NIGHTS - 1]]),
      ),
    );
    expect(response.status).toBe(200);
    expect(mocks.store.burnWish).toHaveBeenCalledWith(
      PARTICIPANT,
      BURN_ORDER[BURN_NIGHTS - 1],
    );
  });

  it("still refuses burns past tonight's own wish — no burning ahead of the calendar", async () => {
    // Ten burned during night 11's window: tonight's own (the 11th) is
    // owed; a crafted PUT claiming a twelfth is one wish too many.
    serveSealedJar(BURN_ORDER.slice(0, 10));
    vi.setSystemTime(new Date("2026-12-31T21:00:00Z"));
    const response = await PUT(
      putRequest(
        putState(
          (w) => (w.content ?? ""),
          [BURN_ORDER[10], BURN_ORDER[11]],
        ),
      ),
    );
    expect(response.status).toBe(409);
    expect(mocks.store.burnWish).not.toHaveBeenCalled();
  });
});
