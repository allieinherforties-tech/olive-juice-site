import { describe, expect, it } from "vitest";
import {
  buildBeginningEmail,
  sendBeginningEmail,
  sendBeginningEmailBestEffort,
} from "@/lib/email/beginning";
import { BEGINNING_EMAIL_COPY } from "@/lib/email/copy";
import type { EmailTransport, SentEmail } from "@/lib/email/transport";
import type { RenderedEmail } from "@/lib/email/templates";
import { DryRunTransport } from "@/lib/email/transport";
import { FakeWishStore, fakeParticipant } from "./fake-store";
import deck from "../fixtures/copy-deck.json";

/**
 * Beginning-email tests (spec OD-5): the SENDING_ENABLED gate, the
 * seal-time send's preconditions, idempotency via the ritual_state
 * marker (never a send_log row), and the fidelity assertions that
 * replace the sweep's coverage for the one sanctioned exception — the
 * rendered list equals the stored wishes, ordinal order, HTML-escaped.
 */

const BASE_URL = "https://wishes.olivejuice.digital";

function withFlag<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const original = process.env.SENDING_ENABLED;
  process.env.SENDING_ENABLED = value;
  return fn().finally(() => {
    if (original === undefined) delete process.env.SENDING_ENABLED;
    else process.env.SENDING_ENABLED = original;
  });
}

/** Thirteen wishes, ordinal order — wish 3 is participant input with HTML in it. */
const WISHES = Array.from({ length: 13 }, (_, i) =>
  i === 2
    ? "Keep a <script>alert(\"x\")</script> free weekend & a slow morning"
    : `Wish number ${i + 1}, in her own words`,
);

/** A participant whose jar has sealed with all thirteen wishes stored. */
async function sealedParticipant(
  store: FakeWishStore,
  participant: ReturnType<typeof fakeParticipant> = fakeParticipant({ id: "p-1" }),
): Promise<void> {
  await store.upsertParticipant(participant);
  for (const [i, wish] of WISHES.entries()) {
    await store.saveWish(participant.id, i + 1, wish);
  }
  await store.sealWishes(participant.id);
  await store.saveRitualMeta(participant.id, { sealedAt: "2026-12-19T22:10:00.000Z" });
}

/** Narrow buildBeginningEmail's null (no participant) out of the tests. */
function expectRendered(rendered: RenderedEmail | null): RenderedEmail {
  if (rendered === null) throw new Error("expected a rendered beginning email");
  return rendered;
}

describe("SENDING_ENABLED gate", () => {
  it("sends and stamps nothing while the flag is false (ships false)", async () => {
    await withFlag("false", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await sealedParticipant(store);
      const result = await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
      });
      expect(result).toEqual({ sent: false, reason: "disabled" });
      expect(transport.sent()).toHaveLength(0);
      const meta = await store.getRitualMeta("p-1");
      expect(meta.beginningEmailSentAt).toBeNull();
    });
  });
});

describe("the seal-time send", () => {
  it("sends once at the seal and stamps the marker, never a send_log row", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await sealedParticipant(store);

      const result = await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
        now: new Date("2026-12-19T22:11:00.000Z"),
      });

      expect(result).toEqual({ sent: true });
      expect(transport.sent()).toHaveLength(1);
      expect(transport.sent()[0].subject).toBe("Your thirteen wishes");
      expect(transport.sent()[0].to).toBe("friend@example.com");
      // The edit invitation (Allie's Dec 21 review): her sentence rides the
      // send, linked to the magic-link entry — a night-0 deep-link token,
      // not single-use — in both the HTML anchor and the text version. The
      // anchor interrupts the sentence in HTML, so the full line is
      // asserted on the text version. This seal lands Dec 19 — before the
      // ritual — so the computed phrase names the Night-1 date (the
      // evergreen-date fix), never "tonight".
      const sent = transport.sent()[0];
      expect(sent.html).toMatch(
        new RegExp(
          `Want to change any of these\\? You can <a href="${BASE_URL}/ritual\\?token=[A-Za-z0-9_.-]+" style="color:inherit;">edit every wish</a> right up until your first one burns on December 21 at 8\\.`,
        ),
      );
      expect(sent.text).toContain(
        `Want to change any of these? You can edit every wish right up until your first one burns on December 21 at 8.\n${BASE_URL}/ritual?token=`,
      );
      const meta = await store.getRitualMeta("p-1");
      expect(meta.beginningEmailSentAt?.toISOString()).toBe(
        "2026-12-19T22:11:00.000Z",
      );
      // The marker lives on ritual_state: no send_log row exists to
      // distort decideCatchUp.
      expect(store.sendLog).toHaveLength(0);
    });
  });

  it("a seal on the Night-1 date before 8pm keeps Allie's approved sentence verbatim", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await sealedParticipant(store);
      // 7:11pm Dec 21 in the participant's zone (America/New_York): the
      // Night-1 boundary is tonight at 8pm — her approved line, untouched.
      await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
        now: new Date("2026-12-22T00:11:00.000Z"),
      });
      expect(transport.sent()[0].text).toContain(
        `${BEGINNING_EMAIL_COPY.editLine}\n${BASE_URL}/ritual?token=`,
      );
    });
  });

  it("a Dec 23 late joiner reads their own first fire, from their stored timezone", async () => {
    await withFlag("true", async () => {
      // 7:11pm Dec 23 in New York: night 3 is lit, the next boundary is
      // tonight at 8pm — the participant's own next local 8pm, never the
      // ritual-wide December 21.
      const eastern = new FakeWishStore();
      const easternTransport = new DryRunTransport();
      await sealedParticipant(
        eastern,
        fakeParticipant({ id: "p-late", timezone: "America/New_York" }),
      );
      await sendBeginningEmail({
        store: eastern,
        participantId: "p-late",
        baseUrl: BASE_URL,
        transport: easternTransport,
        now: new Date("2026-12-24T00:11:00.000Z"),
      });
      expect(easternTransport.sent()[0].text).toContain(
        "right up until your first one burns tonight at 8.",
      );

      // The same participant sealing two hours later (9:11pm Dec 23 in New
      // York) reads tomorrow — while the same instant in Los Angeles
      // (6:11pm, still before 8pm) still reads tonight. The stored zone
      // decides, never the server's clock.
      const sealedLater = new FakeWishStore();
      const laterTransport = new DryRunTransport();
      await sealedParticipant(
        sealedLater,
        fakeParticipant({ id: "p-late-2", timezone: "America/New_York" }),
      );
      await sendBeginningEmail({
        store: sealedLater,
        participantId: "p-late-2",
        baseUrl: BASE_URL,
        transport: laterTransport,
        now: new Date("2026-12-24T02:11:00.000Z"),
      });
      expect(laterTransport.sent()[0].text).toContain(
        "right up until your first one burns tomorrow at 8.",
      );

      const pacific = new FakeWishStore();
      const pacificTransport = new DryRunTransport();
      await sealedParticipant(
        pacific,
        fakeParticipant({ id: "p-late-3", timezone: "America/Los_Angeles" }),
      );
      await sendBeginningEmail({
        store: pacific,
        participantId: "p-late-3",
        baseUrl: BASE_URL,
        transport: pacificTransport,
        now: new Date("2026-12-24T02:11:00.000Z"),
      });
      expect(pacificTransport.sent()[0].text).toContain(
        "right up until your first one burns tonight at 8.",
      );
    });
  });

  it("a retried seal PUT sends once — the marker is the lock", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await sealedParticipant(store);
      await sendBeginningEmail({ store, participantId: "p-1", baseUrl: BASE_URL, transport });
      // The retried PUT re-enters the sealed branch and lands here.
      const retried = await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
      });
      expect(retried).toEqual({ sent: false, reason: "already-sent" });
      expect(transport.sent()).toHaveLength(1);
    });
  });

  it("does not send before the jar seals", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await store.upsertParticipant(fakeParticipant({ id: "p-1" }));
      for (const [i, wish] of WISHES.entries()) {
        await store.saveWish("p-1", i + 1, wish);
      }
      const result = await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
      });
      expect(result).toEqual({ sent: false, reason: "not-sealed" });
      expect(transport.sent()).toHaveLength(0);
    });
  });

  it("honors Stop the nightly emails like every other email", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      const transport = new DryRunTransport();
      await sealedParticipant(store);
      await store.setUnsubscribedAt("p-1", new Date());
      const result = await sendBeginningEmail({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport,
      });
      expect(result).toEqual({ sent: false, reason: "unsubscribed" });
      expect(transport.sent()).toHaveLength(0);
    });
  });
});

describe("fidelity: the list is hers, exactly as written", () => {
  it("renders the stored wishes in ordinal order, one per line", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await sealedParticipant(store);
      const rendered = expectRendered(
        await buildBeginningEmail({
          store,
          participantId: "p-1",
          baseUrl: BASE_URL,
        }),
      );
      // Text version: the list equals the stored wishes, in ordinal
      // order, one per line. The list is located by content, not by
      // block index — the opening grew to two paragraphs (Allie's Dec 21
      // rewrite) and may grow again.
      const blocks = rendered.text.split("\n\n");
      const listBlock = blocks.find((b) => b.startsWith(WISHES[0]));
      expect(listBlock, "no text block starts with the first wish").toBeTruthy();
      expect(listBlock!.split("\n")).toEqual(WISHES);
      // The HTML version carries the same order, line by line.
      const htmlIndex = WISHES.map((w) => rendered.html.indexOf(w)).filter(
        (i) => i >= 0,
      );
      expect(htmlIndex).toHaveLength(12); // all but the escaped one
      expect(htmlIndex).toEqual([...htmlIndex].sort((a, b) => a - b));
    });
  });

  it("escapes participant input — a wish with markup renders literally", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await sealedParticipant(store);
      const rendered = expectRendered(
        await buildBeginningEmail({
          store,
          participantId: "p-1",
          baseUrl: BASE_URL,
        }),
      );
      // No raw markup survives into the HTML…
      expect(rendered.html).not.toContain("<script>");
      // …the wish text appears literally, escaped exactly once.
      expect(rendered.html).toContain(
        "Keep a &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; free weekend &amp; a slow morning",
      );
      // The text version is her words, unescaped, as written.
      expect(rendered.text).toContain(WISHES[2]);
    });
  });

  it("renders the greeting variant and the timing-edited copy", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await store.upsertParticipant(fakeParticipant({ id: "p-1", firstName: "Robin" }));
      for (const [i, wish] of WISHES.entries()) {
        await store.saveWish("p-1", i + 1, wish);
      }
      await store.sealWishes("p-1");
      await store.saveRitualMeta("p-1", { sealedAt: "2026-12-19T22:10:00.000Z" });
      const rendered = expectRendered(
        await buildBeginningEmail({
          store,
          participantId: "p-1",
          baseUrl: BASE_URL,
        }),
      );
      expect(rendered.text).toContain("Robin,");
      expect(rendered.text).toContain(
        "Your jar is sealed! I’m so excited that you’re giving this a try. Your thirteen wishes begin their journey soon.",
      );
      expect(rendered.text).toContain(
        "In the nights ahead, you’ll tap a wish in your jar",
      );
    });
  });
});

describe("best-effort at the seal", () => {
  it("a send failure resolves normally — the seal response never carries it", async () => {
    await withFlag("true", async () => {
      const store = new FakeWishStore();
      await sealedParticipant(store);
      const failingTransport: EmailTransport = {
        send: async (): Promise<SentEmail> => {
          throw new Error("resend down");
        },
      };
      // Must not throw, despite the transport failing — and the failure
      // is surfaced loudly in the logs, never swallowed silently.
      await sendBeginningEmailBestEffort({
        store,
        participantId: "p-1",
        baseUrl: BASE_URL,
        transport: failingTransport,
      });
      // The marker stays unstamped, so the safety net can retry.
      const meta = await store.getRitualMeta("p-1");
      expect(meta.beginningEmailSentAt).toBeNull();
    });
  });
});

describe("copy fidelity against the Copy Deck (surface 7a)", () => {
  /**
   * Lines the deck sanctions inside prose cells rather than as standalone
   * values (the screen-copy fidelity test's sanctionedInDeckProse
   * precedent). Each entry names its deck row so a reviewer can verify it.
   */
  const sanctionedInDeckProse: [string, string][] = [
    [
      BEGINNING_EMAIL_COPY.editLine,
      "Surface 7a, 'Edit invitation' — Allie's Dec 21 review, approved verbatim; deck cell not yet updated; flagged in the PR",
    ],
  ];

  it("every beginning-email string appears verbatim in the deck", () => {
    // Same contract as the screen copy's fidelity test: the deck is the
    // source of truth, and code drift fails here loudly.
    const deckValues = new Set(
      deck.flatMap((row) => [row.copy, row.withName, row.notes]).filter(
        (v): v is string => typeof v === "string" && v.length > 0,
      ),
    );
    const strings = [
      BEGINNING_EMAIL_COPY.subject,
      BEGINNING_EMAIL_COPY.greeting,
      BEGINNING_EMAIL_COPY.namedGreeting,
      BEGINNING_EMAIL_COPY.opening,
      BEGINNING_EMAIL_COPY.closing,
      BEGINNING_EMAIL_COPY.editLine,
    ];
    const missing = strings.filter(
      (s) => !deckValues.has(s) && !sanctionedInDeckProse.some(([v]) => v === s),
    );
    expect(missing, `strings not found in the deck: ${missing.join(" | ")}`).toEqual([]);
  });
});
