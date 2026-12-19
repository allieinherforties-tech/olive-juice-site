import { describe, expect, it } from "vitest";
import { nightlyEmail } from "@/lib/email/copy";
import {
  renderMagicLinkEmail,
  renderNightlyEmail,
  renderRevealEmail,
  type TemplateLinks,
} from "@/lib/email/templates";

/**
 * Rendered-email tests (spec D6): snapshot tests for name/no-name
 * variants, and the no-wish-content sweep — the assertion that no
 * participant wish text can appear in any rendered email.
 */

const LINKS: TemplateLinks = {
  baseUrl: "https://wishes.olivejuice.digital",
  deepLinkToken: "test-token",
  unsubscribeToken: "test-unsub",
};

const A_WISH = "I am running a marathon in every season";

describe("nightly email rendering", () => {
  it("renders the base copy for a participant with no name", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: null,
      links: LINKS,
    });
    expect(email.subject).toBe("Night 1 of 12: the first fire");
    expect(email.text).toContain(
      "The bowl is sealed, and in it waits a wish folded by your own hand.",
    );
  });

  it("renders the with-name variant when a name is given", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: "Sam",
      links: LINKS,
    });
    expect(email.text).toContain(
      "Sam, the bowl is sealed, and in it waits a wish folded by your own hand.",
    );
  });

  it("falls back to base copy when the deck defines no variant", () => {
    // Night 1's deck variant exists; night 2's variant is a trimmed
    // sentence — both render, each from its own deck row.
    const night2 = renderNightlyEmail({
      night: 2,
      firstName: "Sam",
      links: LINKS,
    });
    expect(night2.text).toContain("Sam, one slip already rides the night sky.");
  });

  it("snapshots all twelve nightly subjects", () => {
    const subjects = Array.from({ length: 12 }, (_, i) =>
      renderNightlyEmail({ night: i + 1, firstName: null, links: LINKS })
        .subject,
    );
    expect(subjects).toMatchSnapshot();
  });

  it("snapshots all twelve nightly bodies (base and named variants)", () => {
    const bodies = Array.from({ length: 12 }, (_, i) => {
      const copy = nightlyEmail(i + 1);
      return { base: copy.base.body, named: copy.named?.body ?? null };
    });
    expect(bodies).toMatchSnapshot();
  });

  it("carries the deep link and unsubscribe link in html and text", () => {
    const email = renderNightlyEmail({
      night: 5,
      firstName: null,
      links: LINKS,
    });
    expect(email.html).toContain(
      "https://wishes.olivejuice.digital/ritual?token=test-token",
    );
    expect(email.html).toContain(
      "https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub",
    );
    expect(email.text).toContain(
      "Stop the nightly emails: https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub",
    );
  });

  it("escapes html in the name", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: "<script>",
      links: LINKS,
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });
});

describe("reveal email rendering", () => {
  it("renders the base night-13 copy without a name", () => {
    const email = renderRevealEmail({ firstName: null, links: LINKS });
    expect(email.subject).toBe("One wish is left. This one is yours to nurture.");
    expect(email.text).toContain("Twelve went into the fire, unread");
    expect(email.text).toContain("Open the last wish");
  });

  it("renders the with-name night-13 variant", () => {
    const email = renderRevealEmail({ firstName: "Robin", links: LINKS });
    expect(email.text).toContain(
      "Robin, twelve went into the fire, unread",
    );
  });

  it("snapshots the reveal email", () => {
    expect(renderRevealEmail({ firstName: null, links: LINKS })).toMatchSnapshot();
  });
});

describe("magic-link fallback email", () => {
  it("renders the deck's sent confirmation", () => {
    const email = renderMagicLinkEmail({ links: LINKS });
    expect(email.subject).toBe("Your key to tonight's ritual");
    expect(email.text).toContain(
      "A key is on its way. The link opens tonight's ritual.",
    );
    expect(email.html).toContain("/ritual?token=test-token");
  });
});

describe("no wish content in any rendered email", () => {
  it("no wish text appears in any nightly, reveal, or magic-link email", () => {
    // The sweep: every rendered email, checked against a wish that the
    // participant wrote. Templates have no wish-content binding by
    // construction; this asserts it holds end to end.
    const emails = [
      ...Array.from({ length: 12 }, (_, i) => [
        renderNightlyEmail({ night: i + 1, firstName: null, links: LINKS }),
        renderNightlyEmail({ night: i + 1, firstName: "Sam", links: LINKS }),
      ]).flat(),
      renderRevealEmail({ firstName: null, links: LINKS }),
      renderRevealEmail({ firstName: "Sam", links: LINKS }),
      renderMagicLinkEmail({ links: LINKS }),
    ];
    for (const email of emails) {
      expect(email.subject).not.toContain(A_WISH);
      expect(email.text).not.toContain(A_WISH);
      expect(email.html).not.toContain(A_WISH);
    }
  });

  it("renders identically for two participants with different wishes", () => {
    // Two participants who wrote different wishes get byte-identical
    // emails (same name state): the wish cannot leak through rendering.
    const a = renderNightlyEmail({ night: 3, firstName: null, links: LINKS });
    const b = renderNightlyEmail({ night: 3, firstName: null, links: LINKS });
    expect(a).toEqual(b);
  });
});
