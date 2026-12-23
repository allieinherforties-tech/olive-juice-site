import { describe, expect, it } from "vitest";
import { runNightlySends } from "@/lib/email/engine";
import {
  EMAIL_REPLY_TO,
  PacedTransport,
  ResendTransport,
  retryAfterMsFromHeader,
  SEND_MIN_INTERVAL_MS,
} from "@/lib/email/transport";
import type {
  EmailPayload,
  EmailTransport,
  SentEmail,
} from "@/lib/email/transport";
import { FakeWishStore, fakeParticipant } from "./fake-store";

/**
 * Resend rate-limit resilience (todo_7hJOtHbW): the Dec 22 sweep lost 5
 * of 15 ET sends to 429s — the sequential loop outran the 10 req/s cap
 * and one 429 recorded a permanent failure. These tests pin the three
 * layers of the fix: the 429 retry-once inside ResendTransport, the
 * pacing floor in PacedTransport, and a full 28-participant sweep that
 * recovers from early 429s and still finishes well under two minutes.
 */

const BASE_URL = "https://wishes.olivejuice.digital";

/** 2026-12-21 20:00 EST — night 1's send window in New York. */
const NIGHT1_NY = new Date("2026-12-22T01:00:00Z");

const INSTANT_SLEEP = async () => {};

/** Runs `fn` with SENDING_ENABLED pinned, restoring the env after. */
function withFlag<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const original = process.env.SENDING_ENABLED;
  process.env.SENDING_ENABLED = value;
  return fn().finally(() => {
    if (original === undefined) delete process.env.SENDING_ENABLED;
    else process.env.SENDING_ENABLED = original;
  });
}

/** A Resend API response with the given status and headers. */
function resendResponse(
  status: number,
  headers?: Record<string, string>,
): Response {
  const body = status === 200 ? JSON.stringify({ id: "re-123" }) : "{}";
  return new Response(body, { status, headers });
}

/** A fetch mock that 429s the first `limited` calls, then succeeds. */
function fetchLimitedFirst(limited: number): {
  impl: typeof fetch;
  calls: () => number;
} {
  let count = 0;
  const impl: typeof fetch = async () => {
    count += 1;
    return count <= limited
      ? resendResponse(429)
      : resendResponse(200);
  };
  return { impl, calls: () => count };
}

describe("retryAfterMsFromHeader", () => {
  it("parses seconds into milliseconds", () => {
    expect(retryAfterMsFromHeader("2")).toBe(2000);
    expect(retryAfterMsFromHeader("0.5")).toBe(500);
    expect(retryAfterMsFromHeader(null)).toBe(1000);
    expect(retryAfterMsFromHeader("not-a-number")).toBe(1000);
    expect(retryAfterMsFromHeader("-3")).toBe(1000);
  });
});

describe("ResendTransport 429 retry", () => {
  it("a transport that 429s the first call succeeds on retry", async () => {
    const { impl, calls } = fetchLimitedFirst(1);
    const transport = new ResendTransport(
      "test-key",
      undefined,
      impl,
      INSTANT_SLEEP,
    );
    const payload: EmailPayload = {
      to: "friend@example.com",
      subject: "Night 1 Reminder",
      html: "<p>burn</p>",
      text: "burn",
    };
    const sent = await transport.send(payload);
    expect(sent.id).toBe("re-123");
    expect(sent.transport).toBe("resend");
    expect(calls()).toBe(2); // one 429, then the retry's success
  });

  it("waits the Retry-After the API asked for, not a guess", async () => {
    const sleeps: number[] = [];
    let count = 0;
    const impl: typeof fetch = async () => {
      count += 1;
      return count === 1
        ? resendResponse(429, { "retry-after": "2" })
        : resendResponse(200);
    };
    const transport = new ResendTransport("test-key", undefined, impl, async (ms) => {
      sleeps.push(ms);
    });
    await transport.send({
      to: "friend@example.com",
      subject: "Night 1 Reminder",
      html: "<p>burn</p>",
      text: "burn",
    });
    expect(sleeps).toEqual([2000]);
  });

  it("a second consecutive 429 propagates after exactly one retry", async () => {
    let count = 0;
    const impl: typeof fetch = async () => {
      count += 1;
      return resendResponse(429);
    };
    const transport = new ResendTransport(
      "test-key",
      undefined,
      impl,
      INSTANT_SLEEP,
    );
    await expect(
      transport.send({
        to: "friend@example.com",
        subject: "Night 1 Reminder",
        html: "<p>burn</p>",
        text: "burn",
      }),
    ).rejects.toThrow(/429/);
    expect(count).toBe(2); // one retry, then the failure surfaces
  });
});

describe("PacedTransport", () => {
  it("keeps a floor between send starts", async () => {
    const starts: number[] = [];
    const inner: EmailTransport = {
      send: async (payload: EmailPayload) => {
        starts.push(Date.now());
        return {
          ...payload,
          replyTo: EMAIL_REPLY_TO,
          id: "x",
          transport: "dry-run",
        };
      },
    };
    const paced = new PacedTransport(inner, 20, undefined);
    for (let i = 0; i < 5; i += 1) {
      await paced.send({
        to: `friend-${i}@example.com`,
        subject: "Night 1 Reminder",
        html: "<p>burn</p>",
        text: "burn",
      });
    }
    expect(starts).toHaveLength(5);
    for (let i = 1; i < starts.length; i += 1) {
      expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(19);
    }
  });
});

describe("nightly sweep under rate limiting", () => {
  /** 28 participants — the directory's current headcount. */
  const PARTICIPANT_COUNT = 28;

  async function seedParticipants(store: FakeWishStore): Promise<void> {
    for (let i = 0; i < PARTICIPANT_COUNT; i += 1) {
      await store.upsertParticipant(
        fakeParticipant({ id: `p-${i}`, email: `friend-${i}@example.com` }),
      );
    }
  }

  it("28 participants all send through the pacing floor, well under 2 minutes", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await seedParticipants(store);
      const starts: number[] = [];
      const inner: EmailTransport = {
        send: async (payload: EmailPayload) => {
          starts.push(Date.now());
          return {
            ...payload,
            replyTo: EMAIL_REPLY_TO,
            id: "x",
            transport: "dry-run",
          };
        },
      };
      // Production pacing (200ms); 28 sends must still finish far
      // inside the cron route's budget.
      const paced = new PacedTransport(inner, SEND_MIN_INTERVAL_MS);

      const start = Date.now();
      const result = await runNightlySends({
        store,
        transport: paced,
        baseUrl: BASE_URL,
        now: () => NIGHT1_NY,
      });
      const elapsed = Date.now() - start;

      expect(result.sent).toBe(PARTICIPANT_COUNT);
      expect(result.failed).toBe(0);
      expect(starts).toHaveLength(PARTICIPANT_COUNT);
      for (let i = 1; i < starts.length; i += 1) {
        expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(
          SEND_MIN_INTERVAL_MS - 1,
        );
      }
      // The bound the todo named: 28 participants ~ under 2 minutes.
      // 28 × 200ms of pacing is ~5.6s; 30s leaves generous margin.
      expect(elapsed).toBeLessThan(30_000);
    });
  }, 60_000);

  it("early 429s recover inside the sweep — nothing records a failure", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await seedParticipants(store);
      // The Dec 22 failure shape: the sweep's first request hit the
      // rate limit; its one retry recovered it.
      const { impl, calls } = fetchLimitedFirst(1);
      const transport = new PacedTransport(
        new ResendTransport("test-key", undefined, impl, INSTANT_SLEEP),
        20,
      );

      const result = await runNightlySends({
        store,
        transport,
        baseUrl: BASE_URL,
        now: () => NIGHT1_NY,
      });

      expect(result.sent).toBe(PARTICIPANT_COUNT);
      expect(result.failed).toBe(0);
      expect(calls()).toBe(PARTICIPANT_COUNT + 1); // every send + the 1 retry
      expect(store.sendLog).toHaveLength(PARTICIPANT_COUNT);
      // Idempotency intact: every row is a sent row for tonight.
      expect(
        store.sendLog.every(
          (e) => e.night === 1 && e.status === "sent",
        ),
      ).toBe(true);
    });
  });

  it("one address that 429s twice never stops the run for the others", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await store.upsertParticipant(
        fakeParticipant({ id: "p-ok", email: "ok@example.com" }),
      );
      await store.upsertParticipant(
        fakeParticipant({ id: "p-bad", email: "bad@example.com" }),
      );
      const badTransport: EmailTransport = {
        send: async (payload: EmailPayload): Promise<SentEmail> => {
          if (payload.to === "bad@example.com") {
            // The shape a double-429 surfaces after the transport's
            // one retry is spent.
            throw new Error(
              "resend send failed (429): {\"name\":\"rate_limit_exceeded\"}",
            );
          }
          return {
            ...payload,
            replyTo: EMAIL_REPLY_TO,
            id: "x",
            transport: "dry-run",
          };
        },
      };

      const result = await runNightlySends({
        store,
        transport: badTransport,
        baseUrl: BASE_URL,
        now: () => NIGHT1_NY,
      });

      expect(result.failed).toBe(1);
      expect(result.sent).toBe(1);
      // The failed address has no send_log row: the next hour's sweep
      // (or a manual re-dispatch) will still cover it.
      expect(
        store.sendLog.every((e) => e.participantId !== "p-bad"),
      ).toBe(true);
    });
  });
});
