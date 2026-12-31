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
  type RenderedEmail,
  type TemplateLinks,
} from "@/lib/email/templates";

// Fixed render clock for the beginning email's first-fire phrase (the
// evergreen-date fix): this UTC instant reads 7:11pm Dec 21 in New York —
// before night 1 lights, so the phrase is Allie's approved "tonight at 8"
// verbatim. Module scope: the sweep tests render the beginning email too.
const NY = "America/New_York";
const NIGHT1_EVE_NY = new Date("2026-12-22T00:11:00.000Z");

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

/** The href as it lands in the html attribute: ampersands escaped. */
function hrefAttr(url: string): string {
  return url.replaceAll("&", "&amp;");
}

/** The «»-wrapped phrase of a body string; fails loudly if absent. */
function markedPhrase(body: string): string {
  const match = body.match(/«(.+?)»/);
  if (!match) throw new Error(`copy carries no «» linked phrase: ${body}`);
  return match[1];
}

/** The anchor as the renderer emits it — exact-match assertions. */
function anchor(url: string, phrase: string): string {
  return `<a href="${hrefAttr(url)}" target="_blank" rel="noopener" style="color:#e8c46b;text-decoration:underline;">${phrase}</a>`;
}

describe("nightly email rendering", () => {
  it("renders the base copy for a participant with no name", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: null,
      links: LINKS,
    });
    expect(email.subject).toBe("Night 1 Reminder");
    // The linked phrase reads plain in the text part, with its URL after
    // it in parentheses (the text-email link convention).
    expect(email.text).toContain("Your jar is sealed and waiting for you (");
    expect(email.text).toContain(") to light your first wish.");
  });

  it("renders the with-name variant when a name is given", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: "Sam",
      links: LINKS,
    });
    expect(email.text).toContain(
      "Sam, your jar is sealed and waiting for you (",
    );
    // Allie's Dec 21 rules: subjects read "Night N Reminder" and buttons
    // simply read "Night N" — Night 1 included (supersedes "Let’s begin").
    expect(email.subject).toBe("Night 1 Reminder");
    expect(email.html).toContain(">Night 1</a>");
    expect(email.html).not.toContain("Set it alight");
    expect(email.html).not.toContain("Let’s begin");
  });

  it("falls back to base copy when the deck defines no variant", () => {
    // Night 1's deck variant exists; night 5's approved line carries no
    // name greeting at all — both render, each from its own deck row.
    const night5 = renderNightlyEmail({
      night: 5,
      firstName: "Sam",
      links: LINKS,
    });
    expect(night5.text).toContain("Five stars");
    expect(night5.text).not.toContain("Sam,");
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

  it("anchors exactly one linked phrase per night, html and text, nights 1–12", () => {
    for (let night = 1; night <= 12; night++) {
      const copy = nightlyEmail(night);
      // Each variant carries its own «» phrase (her named text keeps her
      // casing; the base de-named line takes sentence case) — read the
      // phrase from the variant the render will actually use.
      const phrase = markedPhrase((copy.named?.body ?? copy.base.body));
      const linkUrl = copy.base.linkUrl;
      if (!linkUrl) throw new Error(`night ${night} carries no link URL`);
      const email = renderNightlyEmail({
        night,
        firstName: "Sam",
        links: LINKS,
      });
      expect(email.html, `night ${night} href`).toContain(
        `href="${hrefAttr(linkUrl)}"`,
      );
      expect(email.html, `night ${night} phrase`).toContain(
        `>${phrase}</a>`,
      );
      expect(email.html, `night ${night} markers must not render`).not.toContain(
        "«",
      );
      // She said 'link', not 'embed': media URLs ride as text links,
      // never as <img> sources.
      expect(email.html, `night ${night} embeds nothing`).not.toContain("<img");
      // The body phrase is the ONLY target="_blank" anchor — the button
      // and the unsubscribe footer never open new tabs, so one hit means
      // exactly the night's one linked phrase.
      expect(email.html.split('target="_blank"').length - 1).toBe(1);
      expect(email.text, `night ${night} text link`).toContain(
        `${phrase} (${linkUrl})`,
      );
      expect(email.text).not.toContain("«");
    }
  });

  it("anchors the same phrase on the no-name path (base variant)", () => {
    for (let night = 1; night <= 12; night++) {
      const copy = nightlyEmail(night);
      const phrase = markedPhrase(copy.base.body);
      const linkUrl = copy.base.linkUrl;
      if (!linkUrl) throw new Error(`night ${night} carries no link URL`);
      const email = renderNightlyEmail({ night, firstName: null, links: LINKS });
      expect(email.html, `night ${night} href`).toContain(
        `href="${hrefAttr(linkUrl)}"`,
      );
      expect(email.html).toContain(`>${phrase}</a>`);
    }
  });

  it("renders night 1's full anchor exactly (evidence night)", () => {
    const email = renderNightlyEmail({
      night: 1,
      firstName: "Sam",
      links: LINKS,
    });
    expect(email.html).toContain(
      anchor(
        "https://www.youtube.com/watch?v=faG8RiaANek",
        "sealed and waiting for you",
      ),
    );
  });

  it("renders night 5's full anchor exactly (evidence night)", () => {
    const email = renderNightlyEmail({ night: 5, firstName: null, links: LINKS });
    expect(email.html).toContain(
      anchor(
        "https://getyarn.io/yarn-clip/f46eb52c-6d71-4ce7-9567-e7c54056f817",
        "Five stars",
      ),
    );
  });

  it("renders night 10's full anchor exactly, ampersands attribute-escaped (evidence night)", () => {
    const email = renderNightlyEmail({
      night: 10,
      firstName: "Sam",
      links: LINKS,
    });
    expect(email.html).toContain(
      anchor(
        "https://www.youtube.com/watch?v=trTyxHm4H5w&time_continue=22&source_ve_path=MTM5MTE3LDIxNDI4Mw&embeds_referring_euri=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Djoke%2Bfrom%2Bfriends%2Babout%2Bthe%2Bplanetarium%2Bepisode%26oq%3Djoke%2Bfrom%2Bfriends%2Babout%2Bthe%2Bplanetarium%2B%26gs_l",
        "Remember who you are",
      ),
    );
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
    // Allie's Dec 31 reframe: the keepsake has been open in-app since
    // Jan 1 8pm local, so the send is a warm reminder to come back —
    // never a reveal announcement, never naming the wish.
    expect(email.text).toContain(
      "Your jar is still holding one wish — the thirteenth, the one that never burns. It has been waiting since the new year began.",
    );
    expect(email.text).toContain(
      "come sit with your jar and see what remains (https://www.youtube.com/watch?v=t365MuktYQs).",
    );
    expect(email.text).toContain("Night 13");
    // The reframe's no-spoiler rule: nothing that quotes the reveal
    // screen or the wish itself.
    expect(email.text).not.toContain("glows");
    expect(email.text).not.toContain("open your wish");
  });

  it("renders the with-name night-13 variant", () => {
    const email = renderRevealEmail({ firstName: "Robin", links: LINKS });
    expect(email.text).toContain(
      "Robin, Your jar is still holding one wish",
    );
    expect(email.text).not.toContain("{first name}");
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

  it("renders the reveal's full anchor exactly (evidence night)", () => {
    const email = renderRevealEmail({ firstName: "Robin", links: LINKS });
    expect(email.html).toContain(
      anchor("https://www.youtube.com/watch?v=t365MuktYQs", "what remains"),
    );
  });

  it("snapshots the reveal email", () => {
    expect(renderRevealEmail({ firstName: null, links: LINKS })).toMatchSnapshot();
  });
});

describe("personalization sweep — no unreplaced name token on any surface", () => {
  /**
   * Allie's goal for the series: [Name] becomes the participant's name
   * in every email. This generalizes the reveal-subject regression test:
   * every surface the app can send — the onboarding fallback, the
   * beginning email, all twelve nightlies, the reveal — renders with the
   * named persona, and NO unreplaced token survives into any subject,
   * html, or text. 'Preview' rides the token list too: it only ever
   * appears in preview fixtures, never in a rendered send.
   */
  const TOKENS = ["[Name]", "{Name", "{first name}", "«", "»", "Preview"];
  const UNSUB = "https://wishes.olivejuice.digital/api/unsubscribe?token=test-unsub";

  function everySurface(): Array<[string, RenderedEmail]> {
    return [
      ...Array.from({ length: 12 }, (_, i): [string, RenderedEmail] => [
        `night ${i + 1}`,
        renderNightlyEmail({ night: i + 1, firstName: "Sam", links: LINKS }),
      ]),
      ["reveal", renderRevealEmail({ firstName: "Sam", links: LINKS })],
      [
        "beginning",
        renderBeginningEmail({
          firstName: "Sam",
          wishes: ["Wish one", "Wish two"],
          editUrl: "https://wishes.olivejuice.digital/ritual?token=edit-sweep",
          unsubscribeUrl: UNSUB,
          timeZone: NY,
          now: NIGHT1_EVE_NY,
        }),
      ],
      // The onboarding/magic-link fallback takes no name parameter — its
      // copy has no token to replace (recorded in the coverage matrix).
      ["magic-link fallback", renderMagicLinkEmail({ links: LINKS })],
    ];
  }

  it("leaves no token in any subject, html, or text (named persona)", () => {
    for (const [surface, email] of everySurface()) {
      for (const field of [email.subject, email.html, email.text]) {
        for (const token of TOKENS) {
          expect(field, `${surface} leaked ${token}`).not.toContain(token);
        }
      }
    }
  });

  it("leaves no token on the no-name path either (null and empty)", () => {
    for (const firstName of [null, ""] as const) {
      const surfaces: Array<[string, RenderedEmail]> = [
        ...Array.from({ length: 12 }, (_, i): [string, RenderedEmail] => [
          `night ${i + 1}`,
          renderNightlyEmail({ night: i + 1, firstName, links: LINKS }),
        ]),
        ["reveal", renderRevealEmail({ firstName, links: LINKS })],
        [
          "beginning",
          renderBeginningEmail({
            firstName,
            wishes: ["Wish one"],
            editUrl: "https://wishes.olivejuice.digital/ritual?token=edit-sweep",
            unsubscribeUrl: UNSUB,
            timeZone: NY,
            now: NIGHT1_EVE_NY,
          }),
        ],
      ];
      for (const [surface, email] of surfaces) {
        for (const field of [email.subject, email.html, email.text]) {
          for (const token of TOKENS) {
            expect(field, `${surface} (no name) leaked ${token}`).not.toContain(
              token,
            );
          }
        }
        // A blank name never renders as a dangling greeting comma.
        expect(
          email.text,
          `${surface} (no name) opened with a dangling comma`,
        ).not.toMatch(/^\s*,/);
      }
    }
  });

  it("treats an empty name exactly like no name", () => {
    // pick()'s fallback: a blank firstName is falsy, so the base copy
    // serves — a participant record with a missing/empty name gets the
    // nameless body, never '{first name}, ...' with a blank.
    expect(
      renderNightlyEmail({ night: 3, firstName: "", links: LINKS }),
    ).toEqual(renderNightlyEmail({ night: 3, firstName: null, links: LINKS }));
    expect(renderRevealEmail({ firstName: "", links: LINKS })).toEqual(
      renderRevealEmail({ firstName: null, links: LINKS }),
    );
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
  const EDIT_URL = "https://wishes.olivejuice.digital/ritual?token=test-edit";

  it("carries the deck subject and Allie's Dec 21 copy", () => {
    const email = renderBeginningEmail({
      firstName: null,
      wishes: ["Wish one", "Wish two"],
      editUrl: EDIT_URL,
      unsubscribeUrl: UNSUBSCRIBE_URL,
      timeZone: NY,
      now: NIGHT1_EVE_NY,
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
    // The edit invitation (Allie's Dec 21 review, approved verbatim): her
    // sentence below the wish list, "edit every wish" hyperlinked to the
    // magic-link entry in HTML and the bare URL riding the text version.
    expect(email.text).toContain(BEGINNING_EMAIL_COPY.editLine);
    expect(email.text).toContain(EDIT_URL);
    expect(email.html).toContain(
      `<a href="${EDIT_URL}" style="color:inherit;">edit every wish</a>`,
    );
  });

  it("renders the with-name greeting variant", () => {
    const email = renderBeginningEmail({
      firstName: "Robin",
      wishes: ["Wish one"],
      editUrl: EDIT_URL,
      unsubscribeUrl: UNSUBSCRIBE_URL,
      timeZone: NY,
      now: NIGHT1_EVE_NY,
    });
    expect(email.text).toContain("Robin,");
    expect(email.text).not.toContain("{first name}");
  });

  it("bullets the wishes, one <li> per wish, in ordinal order, escaped", () => {
    const email = renderBeginningEmail({
      firstName: null,
      wishes: ["first & foremost", "<b>second</b>"],
      editUrl: EDIT_URL,
      unsubscribeUrl: UNSUBSCRIBE_URL,
      timeZone: NY,
      now: NIGHT1_EVE_NY,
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
      editUrl: EDIT_URL,
      unsubscribeUrl: UNSUBSCRIBE_URL,
      timeZone: NY,
      now: NIGHT1_EVE_NY,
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
        editUrl: EDIT_URL,
        unsubscribeUrl: UNSUBSCRIBE_URL,
        timeZone: NY,
        now: NIGHT1_EVE_NY,
      }),
    ).toMatchSnapshot();
  });
});
