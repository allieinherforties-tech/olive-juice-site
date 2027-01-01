import { describe, expect, it } from "vitest";
import { runNightlySends, decideCatchUp } from "@/lib/email/engine";
import { sendMagicLinkEmail } from "@/lib/email/magic-link";
import type { EmailPayload, EmailTransport, SentEmail } from "@/lib/email/transport";
import { DryRunTransport, EMAIL_REPLY_TO } from "@/lib/email/transport";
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
      expect(transport.sent()[0].subject).toBe("Night 1 Reminder");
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
          return {
            ...payload,
            replyTo: EMAIL_REPLY_TO,
            id: "x",
            transport: "dry-run",
          };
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
      expect(sent.subject).toBe("Night 4 Reminder");
      expect(sent.text).toContain("A few nights to catch up on.");
      // Night 4's Dec 21 rewrite, base variant, with its linked phrase.
      expect(sent.text).toContain(
        "By now you’re in the flow (https://philadelphiaprintworks.com/cdn/shop/collections/Yoga_24.jpg?v=1715794064&width=1070). Sit, breathe once, let it burn.",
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
      expect(transport.sent()[0].text).toContain("Quick catch-up:");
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

describe("beginning-email safety net", () => {
  /** Seal a participant's thirteen wishes so the net has a final list. */
  async function sealThirteen(store: FakeWishStore): Promise<void> {
    await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
    for (let i = 1; i <= 13; i += 1) {
      await store.saveWish("p-1", i, `Wish number ${i}`);
    }
    await store.sealWishes("p-1");
    await store.saveRitualMeta("p-1", { sealedAt: "2026-12-19T22:10:00.000Z" });
  }

  it("a cleared marker sends exactly once, then the marker is the lock", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await sealThirteen(store);

      const first = await runNightlySends(deps);
      expect(first.beginningEmailSafetyNet).toBe(1);
      // The beginning email AND night 1's nightly email both went out.
      expect(transport.sent()).toHaveLength(2);
      expect(transport.sent()[0].subject).toBe("Your thirteen wishes");
      const meta = await store.getRitualMeta("p-1");
      expect(meta.beginningEmailSentAt).not.toBeNull();

      const second = await runNightlySends(deps);
      // The marker, not the run, is the lock: no second beginning email,
      // and night 1's nightly email is already-sent, so nothing new goes.
      expect(second.beginningEmailSafetyNet).toBe(0);
      expect(second.alreadySent).toBe(1);
      expect(transport.sent()).toHaveLength(2);
    });
  });

  it("a post-burn short list is tolerated, not a failure", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      await sealThirteen(store);
      // A late-joiner's catch-up burn already took two wishes' text.
      await store.burnWish("p-1", 4);
      await store.burnWish("p-1", 9);

      const result = await runNightlySends(deps);
      expect(result.failed).toBe(0);
      expect(result.beginningEmailSafetyNet).toBe(1);
      const beginning = transport.sent()[0];
      expect(beginning.subject).toBe("Your thirteen wishes");
      // The net sends what remains: eleven lines, no burned text.
      expect(beginning.text).toContain("Wish number 1");
      expect(beginning.text).not.toContain("Wish number 4");
      expect(beginning.text).not.toContain("Wish number 9");
    });
  });

  it("does not fire before the jar seals or outside the ritual", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT1_NY);
      // Unsealed: wishes still editable, no beginning email.
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      for (let i = 1; i <= 13; i += 1) {
        await store.saveWish("p-1", i, `Wish number ${i}`);
      }
      const result = await runNightlySends(deps);
      expect(result.beginningEmailSafetyNet).toBe(0);
      // The nightly engine still sends night 1's email — the net is what
      // held back (the list isn't final yet).
      expect(transport.sent()).toHaveLength(1);
      expect(transport.sent()[0].subject).toBe("Night 1 Reminder");
      expect(await store.getRitualMeta("p-1")).toMatchObject({
        beginningEmailSentAt: null,
      });
    });
  });
});

describe("night 13 closing intention (Allie's Jan 1 rule)", () => {
  /** 2027-01-02 20:00 ET — night 13's send window in New York. */
  const NIGHT13_NY = new Date("2027-01-03T01:00:00Z");

  it("skips a participant who has already opened the keepsake", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT13_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      // The read receipt (reveal_viewed_at) is still the skip lock —
      // stamped when the reveal screen actually served the keeper's
      // text. Viewers keep their intention; it lives on the reveal.
      await store.saveRitualMeta("p-1", {
        revealViewedAt: "2027-01-01T21:00:00.000Z",
      });

      const result = await runNightlySends(deps);
      expect(result.sent).toBe(0);
      const outcome = result.outcomes.find((o) => o.participantId === "p-1");
      expect(outcome?.outcome).toBe("skipped");
      expect(outcome?.detail).toBe("keepsake already accessed");
      expect(transport.sent()).toHaveLength(0);
      expect(store.sendLog).toHaveLength(0);
    });
  });

  it("sends to an unviewed participant with ZERO burns — no burn gate exists", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT13_NY);
      // Sealed but never played along: no burns recorded, no send_log
      // rows. The engine reads neither — catch-up lands straight on
      // tonight's night — so the intention email reaches them.
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );

      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      const email = transport.sent()[0];
      expect(email.subject).toBe("Night 13 Reminder");
      // The closing register: delivers the intention, invites them
      // back — and makes sense when not a single wish has burned.
      expect(email.text).toContain(
        "Your jar still holds everything you gave it",
      );
      expect(email.text).toContain(
        "the ritual will catch you up whenever you return",
      );
      expect(email.text).not.toContain("glows instead of burning");
      expect(email.text).not.toContain("Come open your wish for 2027");
    });
  });

  it("sends to an unviewed participant who is part-way through the burns", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT13_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      // Last emailed night 5: the night-13 intention still goes out,
      // with the catch-up nudge riding on top.
      await store.logSend({
        night: 5,
        participantId: "p-1",
        sentAt: new Date("2026-12-27T01:00:00Z"),
        status: "sent",
      });

      const result = await runNightlySends(deps);
      expect(result.sent).toBe(1);
      const email = transport.sent()[0];
      expect(email.subject).toBe("Night 13 Reminder");
      expect(email.text).toContain(
        "Your jar still holds everything you gave it",
      );
    });
  });

  it("skips an unsubscribed participant on night 13", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT13_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "friend@example.com" }),
      );
      // Unsubscribe flows through setUnsubscribedAt, as the route does it.
      await store.setUnsubscribedAt("p-1", new Date());

      const result = await runNightlySends(deps);
      expect(result.sent).toBe(0);
      const outcome = result.outcomes.find((o) => o.participantId === "p-1");
      expect(outcome?.outcome).toBe("skipped");
      expect(outcome?.detail).toBe("unsubscribed");
      expect(transport.sent()).toHaveLength(0);
      expect(store.sendLog).toHaveLength(0);
    });
  });

  it("skips a QA test account", async () => {
    await withFlag("true", async () => {
      const { store, transport, deps } = makeDeps(NIGHT13_NY);
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", email: "qa-e2e-night13@example.com" }),
      );

      const result = await runNightlySends(deps);
      expect(result.sent).toBe(0);
      const outcome = result.outcomes.find((o) => o.participantId === "p-1");
      expect(outcome?.outcome).toBe("skipped");
      expect(outcome?.detail).toBe("qa-email");
      expect(transport.sent()).toHaveLength(0);
      expect(store.sendLog).toHaveLength(0);
    });
  });
});
