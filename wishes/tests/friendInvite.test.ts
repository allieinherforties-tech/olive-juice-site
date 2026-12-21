import { afterEach, describe, expect, it, vi } from "vitest";
import { sendFriendInviteEmail, FRIEND_INVITE_SITE_URL } from "@/lib/email/invite";
import { DryRunTransport, EMAIL_REPLY_TO, EMAIL_FROM } from "@/lib/email/transport";
import type { EmailPayload, EmailTransport, SentEmail } from "@/lib/email/transport";
import { FRIEND_INVITE_CAP } from "@/lib/db/store";
import { FakeWishStore, fakeParticipant } from "./email/fake-store";

/**
 * The friend-invite tests (work order OD-8): the SENDING_ENABLED gate,
 * the plain-URL guarantee (the email's one URL is the site root — never
 * /api/auth, never a token-bearing link), the optional note's
 * sanitization, and the jar's lifetime cap. Send-path tests run against
 * the FakeWishStore and a recording transport; the cap's Postgres
 * enforcement has its own integration test (tests/db).
 */

/** A recording transport: captures payloads, forwards to dry-run. */
class RecordingTransport implements EmailTransport {
  readonly sent: EmailPayload[] = [];

  async send(payload: EmailPayload): Promise<SentEmail> {
    this.sent.push(payload);
    return {
      ...payload,
      replyTo: EMAIL_REPLY_TO,
      id: `rec-${this.sent.length}`,
      transport: "dry-run",
    };
  }
}

function withFlag<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const original = process.env.SENDING_ENABLED;
  process.env.SENDING_ENABLED = value;
  return fn().finally(() => {
    if (original === undefined) delete process.env.SENDING_ENABLED;
    else process.env.SENDING_ENABLED = original;
  });
}

function makeDeps() {
  const store = new FakeWishStore();
  const transport = new RecordingTransport();
  return { store, transport };
}

describe("the friend invite send path (OD-8)", () => {
  it("sends nothing while SENDING_ENABLED is false (ships false)", async () => {
    await withFlag("false", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      const result = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
      });
      expect(result).toEqual({ sent: false, reason: "disabled" });
      expect(transport.sent).toHaveLength(0);
      expect(store.friendInvites).toHaveLength(0);
    });
  });

  it("sends nothing while SENDING_ENABLED is unset", async () => {
    await withFlag("", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      const result = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
      });
      expect(result.sent).toBe(false);
      expect(transport.sent).toHaveLength(0);
    });
  });

  it("resolves without sending for an unknown participant", async () => {
    await withFlag("true", async () => {
      const { transport } = makeDeps();
      const store = new FakeWishStore();
      const result = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "nobody",
        friendEmail: "friend@example.com",
      });
      expect(result).toEqual({ sent: false, reason: "no-participant" });
      expect(transport.sent).toHaveLength(0);
    });
  });

  it("sends when the gate is open, and records exactly one ledger row", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      const result = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
        note: "Thinking of you",
      });
      expect(result.sent).toBe(true);
      expect(transport.sent).toHaveLength(1);
      expect(store.friendInvites).toEqual([
        { participantId: "p-1", friendEmail: "friend@example.com" },
      ]);
    });
  });

  it("caps the send at the ledger's lifetime cap, in send order", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      for (let i = 1; i <= FRIEND_INVITE_CAP; i += 1) {
        const result = await sendFriendInviteEmail({
          store,
          transport,
          participantId: "p-1",
          friendEmail: `friend-${i}@example.com`,
        });
        expect(result.sent).toBe(true);
      }
      // The next one is refused before any email leaves.
      const over = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend-6@example.com",
      });
      expect(over).toEqual({ sent: false, reason: "capped" });
      expect(transport.sent).toHaveLength(FRIEND_INVITE_CAP);
      expect(store.friendInvites).toHaveLength(FRIEND_INVITE_CAP);
    });
  });

  it("keeps each participant's ledger separate", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      await store.upsertParticipant(
        fakeParticipant({ id: "p-2", email: "p2@example.com" }),
      );
      for (let i = 0; i < FRIEND_INVITE_CAP; i += 1) {
        await sendFriendInviteEmail({
          store,
          transport,
          participantId: "p-1",
          friendEmail: `friend-${i}@example.com`,
        });
      }
      // p-2's jar is untouched by p-1's full ledger.
      const result = await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-2",
        friendEmail: "friend@example.com",
      });
      expect(result.sent).toBe(true);
      expect(transport.sent).toHaveLength(FRIEND_INVITE_CAP + 1);
    });
  });
});

describe("the invite email's content (criterion 3: plain URL, nothing token-bearing)", () => {
  it("carries the plain site URL and never an auth/token URL", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
        note: "hello",
      });
      const payload = transport.sent[0];
      expect(payload).toBeTruthy();
      // The plain URL, in both renderings.
      expect(payload.text).toContain(FRIEND_INVITE_SITE_URL);
      expect(payload.html).toContain(FRIEND_INVITE_SITE_URL);
      // The forbidden one: no /api/auth anywhere, no token query param.
      expect(payload.text).not.toContain("/api/auth");
      expect(payload.html).not.toContain("/api/auth");
      expect(payload.text).not.toContain("token=");
      expect(payload.html).not.toContain("token=");
      // No unsubscribe URL either: the friend is in no sweep, and the
      // one-shot needs no opt-out (criterion 4).
      expect(payload.text).not.toContain("/api/unsubscribe");
      expect(payload.html).not.toContain("/api/unsubscribe");
    });
  });

  it("never carries wish content even when the note quotes the ritual", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(
        fakeParticipant({ id: "p-1", firstName: "Allie" }),
      );
      // The store's wish content rides no parameter of the send path —
      // this assertion pins the type-level guarantee at runtime too.
      await store.saveWish("p-1", 1, "a lighthouse by the sea");
      await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
      });
      const payload = transport.sent[0];
      expect(payload.text).not.toContain("a lighthouse by the sea");
      expect(payload.html).not.toContain("a lighthouse by the sea");
      expect(payload.subject).not.toContain("a lighthouse by the sea");
      void store;
    });
  });

  it("renders the note as escaped plain text — no HTML injection", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      const injected = '<script>alert("x")</script><a href="evil">click</a>';
      await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
        note: injected,
      });
      const payload = transport.sent[0];
      // The html rendering carries the escaped text, never the markup.
      expect(payload.html).not.toContain("<script>");
      expect(payload.html).not.toContain('href="evil"');
      expect(payload.html).toContain("&lt;script&gt;");
      // The text rendering carries the raw characters (it is plain text —
      // no markup semantics to escape) but as the note, nothing executed.
      expect(payload.text).toContain(injected);
    });
  });

  it("renders without a note cleanly, and trims whitespace-only notes away", async () => {
    await withFlag("true", async () => {
      const { store, transport } = makeDeps();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      await sendFriendInviteEmail({
        store,
        transport,
        participantId: "p-1",
        friendEmail: "friend@example.com",
        note: "   ",
      });
      const payload = transport.sent[0];
      expect(payload.text).toContain(FRIEND_INVITE_SITE_URL);
      expect(payload.text).not.toContain("P.S.");
      expect(payload.subject).toBe("A little ritual for your new year");
    });
  });

  it("rides the shared transport conventions — reply-to and from-address", async () => {
    // The transport stamps these; the class contract is the assertion.
    expect(EMAIL_REPLY_TO).toContain("allie.esslinger@gmail.com");
    expect(EMAIL_FROM).toContain("wishes@send.olivejuice.digital");
  });
});

describe("POST /api/invite (route contract)", () => {
  /**
   * The route builds its store through newStore() (auth/service), so the
   * mock at that seam supplies a minimal ledger-backed store: the real
   * send path (gate, participant check, cap, render, transport) runs
   * against it, with the dry-run transport (no RESEND_API_KEY) catching
   * any send so the tests prove nothing leaves the box.
   */
  function mockSession(session: { participantId: string } | null): {
    recordFriendInvite: ReturnType<typeof vi.fn>;
    dryRun: DryRunTransport;
  } {
    const dryRun = new DryRunTransport();
    const recordFriendInvite = vi.fn(async () => ({ allowed: true }));
    vi.doMock("@/lib/auth/service", () => ({
      getSessionUser: vi.fn(async () => session),
      newStore: vi.fn(() => ({
        getParticipant: vi.fn(async () => fakeParticipant({ id: "p-1" })),
        recordFriendInvite,
        close: vi.fn(async () => {}),
      })),
    }));
    // The route module is imported fresh per test; transportFromEnv()
    // reads RESEND_API_KEY at call time — absent here, so dry-run.
    vi.doMock("@/lib/email/transport", () => ({
      transportFromEnv: vi.fn(() => dryRun),
      EMAIL_REPLY_TO,
      EMAIL_FROM,
    }));
    return { recordFriendInvite, dryRun };
  }

  async function post(body: unknown): Promise<Response> {
    const { POST: stubbed } = await import("@/app/api/invite/route");
    return stubbed(
      new Request("https://wishes.olivejuice.digital/api/invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }

  afterEach(() => {
    vi.doUnmock("@/lib/auth/service");
    vi.doUnmock("@/lib/email/transport");
    vi.resetModules();
  });

  it("401s without a session — the cookie names the sender, never the body", async () => {
    await withFlag("true", async () => {
      mockSession(null);
      const response = await post({ friendEmail: "friend@example.com" });
      expect(response.status).toBe(401);
    });
  });

  it("400s an invalid friend email before any send path runs", async () => {
    await withFlag("true", async () => {
      mockSession({ participantId: "p-1" });
      const response = await post({ friendEmail: "not-an-email" });
      expect(response.status).toBe(400);
    });
  });

  it("answers sent:false (no error) while SENDING_ENABLED is off", async () => {
    await withFlag("", async () => {
      const { recordFriendInvite } = mockSession({ participantId: "p-1" });
      const response = await post({ friendEmail: "friend@example.com" });
      expect(response.status).toBe(200);
      const body = (await response.json()) as { sent: boolean };
      expect(body.sent).toBe(false);
      // The gate precedes the ledger: nothing was recorded either.
      expect(recordFriendInvite).not.toHaveBeenCalled();
    });
  });

  it("answers sent:true when the gate is open and the cap allows", async () => {
    await withFlag("true", async () => {
      const { recordFriendInvite, dryRun } = mockSession({
        participantId: "p-1",
      });
      const response = await post({
        friendEmail: "friend@example.com",
        note: "  hello  ",
      });
      expect(response.status).toBe(200);
      const body = (await response.json()) as { sent: boolean };
      expect(body.sent).toBe(true);
      expect(recordFriendInvite).toHaveBeenCalledWith(
        "p-1",
        "friend@example.com",
        expect.any(Date),
      );
      // The dry-run transport caught exactly one payload, and it is the
      // OD-8 shape: plain URL in, no token-bearing URL anywhere.
      const sent = dryRun.sent();
      expect(sent).toHaveLength(1);
      expect(sent[0].to).toBe("friend@example.com");
      expect(sent[0].text).toContain(FRIEND_INVITE_SITE_URL);
      expect(sent[0].text).not.toContain("token=");
      expect(sent[0].html).not.toContain("token=");
      expect(sent[0].text).not.toContain("/api/auth");
      expect(sent[0].html).not.toContain("/api/auth");
      // The route trims the note before the send path sees it.
      expect(sent[0].text).toContain("hello");
      expect(sent[0].text).not.toContain("  hello  ");
    });
  });

  it("429s when the store's cap refuses, and sends nothing", async () => {
    await withFlag("true", async () => {
      const { recordFriendInvite, dryRun } = mockSession({
        participantId: "p-1",
      });
      recordFriendInvite.mockResolvedValue({ allowed: false });
      const response = await post({ friendEmail: "friend@example.com" });
      expect(response.status).toBe(429);
      expect(dryRun.sent()).toHaveLength(0);
    });
  });

  it("drops an empty note rather than sending whitespace", async () => {
    await withFlag("true", async () => {
      const { dryRun } = mockSession({ participantId: "p-1" });
      await post({ friendEmail: "friend@example.com", note: "   " });
      expect(dryRun.sent()).toHaveLength(1);
      expect(dryRun.sent()[0].text).not.toContain("P.S.");
    });
  });
});
