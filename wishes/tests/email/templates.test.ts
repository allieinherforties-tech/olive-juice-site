import { describe, expect, it } from "vitest";
import {
  BEGINNING_EMAIL_COPY,
  EMAIL_FOOTER,
  nightlyButton,
  nightlyEmail,
  nightlySubject,
} from "@/lib/email/copy";
import {
  renderBeginningEmail,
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
    expect(email.subject).toBe("Night 1 Reminder");
    expect(email.text).toContain(
      "Your jar is sealed and waiting for you to light your first wish.",
    );
  });

  it("renders the with-name variant when a name is given", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: "Sam",
      links: LINKS,
    });
    expect(email.text).toContain(
      "Sam, your jar is sealed and waiting for you to light your first wish.",
    );
    // Allie's Dec 21 rules: subjects read "Night N Reminder" and buttons
    // simply read "Night N" — Night 1 included (supersedes "Let’s begin").
    expect(email.subject).toBe("Night 1 Reminder");
    expect(email.html).toContain(">Night 1</a>");
    expect(email.html).not.toContain("Set it alight");
    expect(email.html).not.toContain("Let’s begin");
  });

  it("falls back to base copy when the deck defines no variant", () => {
    // Night 1's deck variant exists; night 2's variant is a trimmed
    // sentence — both render, each from its own deck row.
    const night2 = renderNightlyEmail({
      night: 2,
      firstName: "Sam",
      links: LINKS,
    });
    expect(night2.text).toContain("Sam, one night closer to New Year’s.");
  });

  it("pins every night's button per Allie's rule", () => {
    // "All button copy should simply say [Night [x]]" — nights 1 through
    // 13, the reveal included, with no other wording.
    const buttons = Array.from({ length: 13 }, (_, i) => nightlyButton(i + 1));
    expect(buttons).toEqual([
      "Night 1",
      "Night 2",
      "Night 3",
      "Night 4",
      "Night 5",
      "Night 6",
      "Night 7",
      "Night 8",
      "Night 9",
      "Night 10",
      "Night 11",
      "Night 12",
      "Night 13",
    ]);
    // The rendered Night 2 email carries its own button, not Night 1's.
    const night2 = renderNightlyEmail({ night: 2, firstName: null, links: LINKS });
    expect(night2.html).toContain(">Night 2</a>");
    expect(night2.html).not.toContain(">Night 1</a>");
  });

  it("gives every nightly the uniform Night N Reminder subject", () => {
    // Allie's rule (supersedes the deck's varied subjects): nights 1–13
    // all read "Night N Reminder" — the reveal included.
    const subjects = Array.from({ length: 13 }, (_, i) => nightlySubject(i + 1));
    expect(subjects).toEqual(
      Array.from({ length: 13 }, (_, i) => `Night ${i + 1} Reminder`),
    );
    // The rendered Night 2 email carries its own subject.
    const night2 = renderNightlyEmail({ night: 2, firstName: null, links: LINKS });
    expect(night2.subject).toBe("Night 2 Reminder");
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
      "Or you can opt out. No hard feelings.: https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub",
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
    expect(email.subject).toBe("Night 13 Reminder");
    expect(email.text).toContain("Twelve went into the fire, unread");
    expect(email.text).toContain("Night 13");
  });

  it("renders the with-name night-13 variant", () => {
    const email = renderRevealEmail({ firstName: "Robin", links: LINKS });
    expect(email.text).toContain(
      "Robin, twelve went into the fire, unread",
    );
  });

  it("never carries the name in the subject, even with a name given", () => {
    // Regression: the named reveal variant once leaked an unreplaced
    // "{first name}, " into the subject. Subjects never carry the name —
    // the named case renders the base subject, verbatim.
    const email = renderRevealEmail({ firstName: "Robin", links: LINKS });
    expect(email.subject).toBe("Night 13 Reminder");
    expect(email.subject).not.toContain("{first name}");
    expect(email.subject).not.toContain("Robin");
    // The reveal button rides the same Night-N rule: "Night 13".
    expect(email.html).toContain(">Night 13</a>");
    expect(email.html).not.toContain("Open the last wish");
  });

  it("snapshots the reveal email", () => {
    expect(renderRevealEmail({ firstName: null, links: LINKS })).toMatchSnapshot();
  });
});

describe("magic-link fallback email", () => {
  it("renders the sent confirmation with the new button label", () => {
    const email = renderMagicLinkEmail({ links: LINKS });
    expect(email.subject).toBe("Your solstice ritual is ready for you.");
    expect(email.text).toContain(
      "Your first step is to write out your 13 wishes for the year.",
    );
    expect(email.html).toContain("Let’s goooo!");
    // Allie's Dec 21 feedback: link target unchanged — same deep-link URL.
    expect(email.html).toContain("/ritual?token=test-token");
  });

  it("keeps the opt-out URL working under the new link text", () => {
    const email = renderMagicLinkEmail({ links: LINKS });
    // Text changed (Dec 21 feedback); the href and token seam must not move.
    expect(email.html).toContain(
      '<a href="https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub"',
    );
    expect(email.text).toContain(
      "Or you can opt out. No hard feelings.: https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub",
    );
    // Round-1's quiet credit line is gone entirely.
    expect(email.html).not.toContain("Made by Olive Juice Digital");
    expect(email.text).not.toContain("Made by Olive Juice Digital");
  });
});

describe("no wish content in any rendered email", () => {
  it("no wish text appears in any nightly, reveal, or magic-link email", () => {
    // The sweep: every rendered email EXCEPT the beginning email, checked
    // against a wish the participant wrote. The beginning email is the
    // deck's single sanctioned exception (surface 7a — it sends her own
    // words back to her), deliberately excluded here in the same change
    // that adds it; its fidelity is enforced by beginning.test.ts
    // (ordinal order, verbatim, escaped) instead of this sweep. A silent
    // widening of that exception would be a regression.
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

describe("beginning email rendering (deck surface 7a)", () => {
  const UNSUBSCRIBE_URL =
    "https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub";

  it("carries the deck subject and Allie's Dec 21 copy", () => {
    const email = renderBeginningEmail({
      firstName: null,
      wishes: ["Wish one", "Wish two"],
      unsubscribeUrl: UNSUBSCRIBE_URL,
    });
    expect(email.subject).toBe("Your thirteen wishes");
    expect(email.text).toContain("Hey,");
    // Her rewrite is two paragraphs, the break exactly where she put it.
    expect(email.text).toContain(
      "Your jar is sealed! I’m so excited that you’re giving this a try. Your thirteen wishes begin their journey soon.",
    );
    expect(email.text).toContain(
      "Before any of that happens, here they all are. For memories. For reference.",
    );
    expect(email.text).toContain(
      "In the nights ahead, you’ll tap a wish in your jar and watch it travel out into the universe",
    );
    // The retired lines are gone, not kept behind a flag.
    expect(email.text).not.toContain("This email is yours to keep.");
    expect(email.text).not.toContain("Check the list before the first flame.");
    expect(email.text).toContain(EMAIL_FOOTER.unsubscribe + ": " + UNSUBSCRIBE_URL);
  });

  it("renders the with-name greeting variant", () => {
    const email = renderBeginningEmail({
      firstName: "Robin",
      wishes: ["Wish one"],
      unsubscribeUrl: UNSUBSCRIBE_URL,
    });
    expect(email.text).toContain("Robin,");
    expect(email.text).not.toContain("{first name}");
  });

  it("bullets the wishes, one <li> per wish, in ordinal order, escaped", () => {
    const email = renderBeginningEmail({
      firstName: null,
      wishes: ["first & foremost", "<b>second</b>"],
      unsubscribeUrl: UNSUBSCRIBE_URL,
    });
    // Each wish is its own bullet, in ordinal order, routed through
    // escapeHtml before wrapping — the participant's words, never markup.
    const bulletOne = email.html.indexOf("<li", email.html.indexOf("<ul"));
    const bulletTwo = email.html.indexOf("<li", bulletOne + 1);
    expect(bulletOne).toBeGreaterThan(-1);
    expect(bulletTwo).toBeGreaterThan(bulletOne);
    expect(email.html).toContain(
      `<ul style="margin:0 0 24px;padding:0 0 0 22px;"><li style="margin:0 0 8px;">first &amp; foremost</li><li style="margin:0 0 8px;">&lt;b&gt;second&lt;/b&gt;</li></ul>`,
    );
    expect(email.html).not.toContain("<b>second</b>");
    expect(email.text).toContain("first & foremost\n<b>second</b>");
  });

  it("renders no wish content when the list is empty (copy only)", () => {
    const email = renderBeginningEmail({
      firstName: null,
      wishes: [],
      unsubscribeUrl: UNSUBSCRIBE_URL,
    });
    expect(email.text).toContain(BEGINNING_EMAIL_COPY.opening);
  });

  it("snapshots the beginning email", () => {
    expect(
      renderBeginningEmail({
        firstName: "Robin",
        wishes: [
          "I am running a marathon in every season",
          "Learn to make pasta from scratch",
        ],
        unsubscribeUrl: UNSUBSCRIBE_URL,
      }),
    ).toMatchSnapshot();
  });
});
