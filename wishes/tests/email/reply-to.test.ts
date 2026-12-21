import { describe, expect, it } from "vitest";
import { DryRunTransport, EMAIL_REPLY_TO, ResendTransport } from "@/lib/email/transport";
import { renderBeginningEmail, renderMagicLinkEmail, renderNightlyEmail, renderRevealEmail } from "@/lib/email/templates";
import type { TemplateLinks } from "@/lib/email/templates";

/**
 * Reply-To regression guard (todo_7wDSF9XR): the approved footer invites
 * replies, but the sending subdomain had no MX records, so every
 * participant reply bounced silently. Every rendered message — every
 * surface, named and base variants — must carry Reply-To routing to
 * Allie's real Gmail. The header is stamped by the transport itself, so
 * no send site can forget it.
 */

const LINKS: TemplateLinks = {
  baseUrl: "https://wishes.olivejuice.digital",
  deepLinkToken: "test-token",
  unsubscribeToken: "test-unsub",
};

const REPLY_ADDRESS = "allie.esslinger@gmail.com";

/** Every rendered surface: 13 nightlies (reveal is night 13), beginning, magic-link. */
function renderEverySurface(firstName: string | null) {
  const nightly = Array.from({ length: 13 }, (_, i) =>
    i === 12
      ? renderRevealEmail({ firstName, links: LINKS })
      : renderNightlyEmail({ night: i + 1, firstName, links: LINKS }),
  );
  const beginning = renderBeginningEmail({
    firstName,
    wishes: ["I am running a marathon in every season"],
    editUrl: `${LINKS.baseUrl}/ritual?token=${LINKS.deepLinkToken}`,
    unsubscribeUrl: `${LINKS.baseUrl}/api/unsubscribe?token=${LINKS.unsubscribeToken}`,
    // The edit invitation's day word rides the participant's stored zone
    // (the evergreen-date fix); this clock reads 7:11pm Dec 21 in New
    // York, pinning the render for this header-focused regression guard.
    timeZone: "America/New_York",
    now: new Date("2026-12-22T00:11:00.000Z"),
  });
  const magicLink = renderMagicLinkEmail({ links: LINKS });
  return [...nightly, beginning, magicLink];
}

describe("Reply-To on every transactional send", () => {
  it("routes the Reply-To header to Allie's real Gmail, not the sending subdomain", () => {
    expect(EMAIL_REPLY_TO).toBe(`Allie Esslinger <${REPLY_ADDRESS}>`);
    expect(EMAIL_REPLY_TO).not.toContain("send.olivejuice.digital");
  });

  it("stamps every rendered surface — all 13 nights, beginning, magic-link — through the transport", async () => {
    const transport = new DryRunTransport();
    for (const firstName of [null, "Mae"]) {
      for (const rendered of renderEverySurface(firstName)) {
        await transport.send({
          to: "friend@example.com",
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        });
      }
    }
    const sent = transport.sent();
    // 15 surfaces x 2 variants (named + base).
    expect(sent).toHaveLength(30);
    for (const message of sent) {
      expect(message.replyTo).toBe(EMAIL_REPLY_TO);
      expect(message.replyTo).toContain(REPLY_ADDRESS);
    }
  });

  it("sends the reply_to field on the Resend wire, alongside the unchanged From", async () => {
    const captured: { body: Record<string, unknown>; auth: string }[] = [];
    const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
      captured.push({
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        auth: String(new Headers(init?.headers).get("Authorization")),
      });
      return new Response(JSON.stringify({ id: "resend-id-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const transport = new ResendTransport("test-key", undefined, fetchImpl);
    await transport.send({
      to: "friend@example.com",
      subject: "Night 1 Reminder",
      html: "<p>hello</p>",
      text: "hello",
    });

    expect(captured).toHaveLength(1);
    expect(captured[0].auth).toBe("Bearer test-key");
    expect(captured[0].body.from).toBe(
      "13 Wishes, a gift from Allie <wishes@send.olivejuice.digital>",
    );
    expect(captured[0].body.reply_to).toBe(EMAIL_REPLY_TO);
    expect(String(captured[0].body.reply_to)).toContain(REPLY_ADDRESS);
  });
});
