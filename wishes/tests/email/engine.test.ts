import { describe, expect, it } from "vitest";
import { runNightlySends, decideCatchUp } from "@/lib/email/engine";
import { sendMagicLinkEmail } from "@/lib/email/magic-link";
import type { EmailPayload, EmailTransport, SentEmail } from "@/lib/email/transport";
import { DryRunTransport } from "@/lib/email/transport";
import { FakeWishStore, fakeParticipant } from "./fake-store";

/**
 * Engine tests (spec D6): the SENDING_ENABLED gate on every send path,
 * catch-up for a participant 3 nights behind, unsubscribe pausing,
 * idempotency, and per-participant isolation.
 */

const BASE_URL = "https://wishes.olivejuice.digital";

/** 2026-12-21 20:00 EST — night 1's send window in New York. */
const NIGHT1_NY = new Date("2026-12-22T01:00:00Z");
/** 2026-12-24 20:00 EST — night 4's send window in New York. */
const NIGHT4_NY = new Date("2026-12-25T01:00:00Z");

function withFlag<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const original = process.env.SENDING_ENABLED;
  process.env.SENDING_ENABLED = value;
  return fn().finally(() => {
    if (original === undefined) delete process.env.SENDING_ENABLED;
    else process.env.SENDING_ENABLED = original;
  });
}

function makeDeps(now: Date) {
  const store = new FakeWishStore();
  const transport = new DryRunTransport();
  return {
    store,
    transport,
    deps: { store, transport, baseUrl: BASE_URL, now: () => now },
  };
}

describe("SENDING_ENABLED gate", () => {
  it("sends nothing while the flag is false (ships false)", async () => {
    await withFlag("false", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      const result = await runNightlySends(deps);
      expect(result.sendingEnabled).toBe(false);
      expect(result.considered).toBe(0);
      expect(transport.sent()).toHaveLength(0);
      expect(store.sendLog).toHaveLength(0);
    });
  });

  it("sends nothing while the flag is unset", async () => {
    await withFlag("", async () => {
      const { transport, deps } = makeDeps(NIGHT1_NY);
      const result = await runNightlySends(deps);
      expect(result.sendingEnabled).toBe(false);
      expect(transport.sent()).toHaveLength(0);
    });
  });

  it("magic-link fallback sends nothing while the flag is false", async () => {
    await withFlag("false", async () => {
      const { store, transport } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      const result = await sendMagicLinkEmail({
        store,
        transport,
        baseUrl: BASE_URL,
        email: "friend@example.com",
      });
      expect(result.sent).toBe(false);
      expect(transport.sent()).toHaveLength(0);
    });
  });

  it("magic-link fallback sends when the flag is true", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      const result = await sendMagicLinkEmail({
        store,
        transport,
        baseUrl: BASE_URL,
        email: "friend@example.com",
      });
      expect(result.sent).toBe(true);
      expect(transport.sent()).toHaveLength(1);
    });
  });

  it("magic-link fallback resolves identically for unknown emails", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps(NIGHT1_NY);
      const result = await sendMagicLinkEmail({
        store,
        transport,
        baseUrl: BASE_URL,
        email: "nobody@example.com",
      });
      expect(result.sent).toBe(false);
      expect(transport.sent()).toHaveLength(0);
    });
  });
});

describe("nightly sends with the flag enabled", () => {
  it("sends night 1's email at 8pm local", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      expect(transport.sent()[0].to).toBe("friend@example.com");
      expect(transport.sent()[0].subject).toBe("Night 1 of 12: the first fire");
      expect(store.sendLog).toEqual([
        expect.objectContaining({
          night: 1,
          participantId: "p-1",
          status: "sent",
        }),
      ]);
    });
  });

  it("does not send outside the local 8pm hour", async () => {
    await withFlag("true", async () => {
      const { transport, deps } = makeDeps(new Date("2026-12-22T02:00:00Z"));
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(0);
      expect(transport.sent()).toHaveLength(0);
    });
  });

  it("is idempotent within the send window", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      await runNightlySends(deps);
      const second = await runNightlySends(deps);
      expect(second.alreadySent).toBe(1);
      expect(transport.sent()).toHaveLength(1); // still just the first
    });
  });

  it("skips unsubscribed participants without touching their wishes", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      // Unsubscribe flows through setUnsubscribedAt, as the route does it.
      await store.setUnsubscribedAt("p-1", new Date());
      const result = await runNightlySends(deps);
      expect(result.skipped).toBe(1);
      expect(transport.sent()).toHaveLength(0);
      expect(store.sendLog).toHaveLength(0);
    });
  });

  it("sends to each participant in their own timezone", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      // New York is in its 8pm window; LA is not (3pm there).
      await store.upsertParticipant(
        fakeParticipant({ id: "p-ny", email: "ny@example.com" }),
      );
      await store.upsertParticipant(
        fakeParticipant({
          id: "p-la",
          email: "la@example.com",
          timezone: "America/Los_Angeles",
        }),
      );
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      expect(transport.sent()[0].to).toBe("ny@example.com");
    });
  });

  it("keeps one participant's failure from stopping the run", async () => {
    await withFlag("true", async () => {
      const { store, deps } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-ok", email: "ok@example.com" }),
      );
      const badTransport: EmailTransport = {
        send: async (payload: EmailPayload): Promise<SentEmail> => {
          if (payload.to === "bad@example.com") {
            throw new Error("resend down");
          }
          return { ...payload, id: "x", transport: "dry-run" };
        },
      };
      await store.upsertParticipant(
        fakeParticipant({ id: "p-bad", email: "bad@example.com" }),
      );
      const result = await runNightlySends({
        ...deps,
        transport: badTransport,
      });
      expect(result.failed).toBe(1);
      expect(result.sent).toBe(1);
    });
  });
});

describe("catch-up", () => {
  it("a participant 3 nights behind gets the catch-up nudge with tonight's email", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT4_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      // Sent nights 1 only; nights 2 and 3 were missed (3 nights behind
      // counting tonight: last sent 1, tonight 4).
      await store.logSend({
        night: 1,
        participantId: "p-1",
        sentAt: new Date("2026-12-22T01:00:00Z"),
        status: "sent",
      });
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      const sent = transport.sent()[0];
      // Tonight's email is night 4's, with the catch-up nudge on top.
      expect(sent.subject).toBe("Night 4 of 12");
      expect(sent.text).toContain("A few nights drifted by.");
      expect(sent.text).toContain(
        "Four nights in, the ritual knows itself.",
      );
    });
  });

  it("decideCatchUp computes nights behind correctly", () => {
    expect(decideCatchUp(4, 1)).toEqual({ night: 4, nightsBehind: 2 });
    expect(decideCatchUp(4, 3)).toEqual({ night: 4, nightsBehind: 0 });
    expect(decideCatchUp(4, 4)).toBeNull();
    expect(decideCatchUp(4, null)).toEqual({ night: 4, nightsBehind: 0 });
    expect(decideCatchUp(0, null)).toBeNull();
  });

  it("a participant up to date gets no catch-up line", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT4_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      await store.logSend({
        night: 3,
        participantId: "p-1",
        sentAt: new Date("2026-12-24T01:00:00Z"),
        status: "sent",
      });
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      expect(transport.sent()[0].text).not.toContain("A few nights drifted by.");
    });
  });

  it("a one-night-behind participant gets the seed line", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT4_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      await store.logSend({
        night: 2,
        participantId: "p-1",
        sentAt: new Date("2026-12-23T01:00:00Z"),
        status: "sent",
      });
      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      expect(transport.sent()[0].text).toContain("The universe waited.");
    });
  });
});

describe("deep-link redemption", () => {
  it("claims a link once and refuses the second use", async () => {
    await withFlag("true", async () => {
      const { store } = makeDeps(NIGHT1_NY);
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      await store.logSend({
        night: 1,
        participantId: "p-1",
        sentAt: NIGHT1_NY,
        status: "sent",
      });
      const first = await store.markDeepLinkUsed("p-1", 1, new Date());
      const second = await store.markDeepLinkUsed("p-1", 1, new Date());
      expect(first).toBe(true);
      expect(second).toBe(false);
    });
  });
});
