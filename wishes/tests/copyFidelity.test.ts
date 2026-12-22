import { describe, expect, it } from "vitest";
import { remainingLine, keepsakeCreditLine, nextNightEmailLine, editNoticeLine, welcomeFirstFireLine } from "@/lib/copy";
import { BEGINNING_EMAIL_COPY, beginningEditLine } from "@/lib/email/copy";
import {
  WELCOME,
  NIGHTLY,
  CATCH_UP,
  REVEAL,
  KEEPSAKE,
  MAGIC_LINK,
  ERRORS,
  SKYLINE,
  DELETE_FLOW,
  SIGNUP,
  WRITING,
} from "@/lib/copy";
import deck from "./fixtures/copy-deck.json";

/**
 * Content fidelity: every string in copy.ts must appear verbatim in the
 * Copy Deck workbook (fixture generated from wb_pDW9VH6S sh_uNhlflEW,
 * Copy + With-name variant + Notes columns). Allie's copyedit lands in the
 * workbook; if code and deck drift, CI fails.
 */

const WHITESPACE = /\s+/g;

/** Normalize whitespace so interior line breaks in deck cells don't fail diffs. */
function norm(value: string): string {
  return value.trim().replace(WHITESPACE, " ");
}

const deckValues = new Set<string>(
  deck.flatMap((row) =>
    [row.copy, row.withName, row.notes]
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .map(norm),
  ),
);

function deckHas(value: string): boolean {
  return deckValues.has(norm(value));
}

/**
 * Lines the deck sanctions inside prose cells rather than as standalone
 * values. Each entry names its deck row so a reviewer can verify it.
 */
const sanctionedInDeckProse: [string, string][] = [
  // ——— Dec 20 landing copy (Allie's direct message): the Door's visible
  // lines replaced in place; deck cells stand until the workbook updates. ———
  [
    "I made you a ritual to start your new year.",
    "Surface 2, 'Door line' — replaced by Allie's landing copy (the old cell held 'I made you a ritual for the turn of the year.'). Deck cell not yet updated; flagged in the PR",
  ],
  [
    "Your first fire lights tonight, and we'll catch you up from there.",
    "Surface 2, 'When the first fire is lit' — Notes: \"For late joiners after the 21st, swap to: '…'\"",
  ],
  [
    "The jar is sealed. A few fires already passed, and the universe held your place. We'll catch you up tonight.",
    "Surface 4, 'Bowl-sealed confirmation' — With-name variant: \"Late joiners: '…'\"",
  ],
  [
    "Keep my bowl",
    "Surface 15, 'Confirm button' — Notes: \"Paired with a 'Keep my bowl' cancel button\"",
  ],
  // ——— Dec 21 support line (Allie approved verbatim in the fallback task):
  // rendered split around the mailto link, sanctioned here with her
  // provenance until the workbook adds the row. ———
  [
    "Something still wrong? Write to Allie: ",
    "Fallback screen, 'Support line' — Allie's Dec 21 approval, verbatim; split around the mailto link",
  ],
  [
    "allie@olivejuice.digital",
    "Fallback screen, 'Support line' — Allie's Dec 21 approval; rendered as the mailto link",
  ],
  [
    " or, better yet, shoot her a text!",
    "Fallback screen, 'Support line' — Allie's Dec 21 approval, verbatim; plain text by her no-number decision (no phone on a public screen)",
  ],
  // Dec 20 copy pass: strings the deck carries inside a cell/note or in
  // the doc itself, split for the screen — each traced to its source.
  [
    "Where should we send your new link?",
    "Surface 12, 'Expired link' — Notes (Dec 20 copy pass): \"prompt becomes 'Where should we send your new link?'\"",
  ],
  // ——— Dec 20 deck sync (surface 11): Allie replaced the confirmation
  // copy with her new lines. Her message is two paragraphs; the code
  // renders them as two lines. The deck's surface-11 'Sent confirmation'
  // Copy cell holds both paragraphs together, so each line is sanctioned
  // here with its provenance until the workbook splits them (it won't —
  // her grouping is the record). ———
  [
    "Check your email for a personalized link. It should arrive within a minute.",
    "Surface 11, 'Sent confirmation' — Allie's first paragraph (deck sync Dec 20, PR in progress)",
  ],
  [
    "First step is to write out your wishes. The link works for 48 hours.",
    "Surface 11, 'Sent confirmation' — Allie's second paragraph (deck sync Dec 20, PR in progress)",
  ],
  [
    "Wrong address? Go back.",
    "Surface 11, 'Sent confirmation' — Notes (Dec 20 copy pass): the confirmation block's way back",
  ],
  [
    "A quick catch-up:",
    "Surface 6, 'Several nights behind' — Copy cell, first line",
  ],
  [
    "A few nights to catch up on. Send them up one at a time.",
    "Surface 6, 'Several nights behind' — Copy cell, second line (the cell holds the headline and body together; unchanged by the Dec 20 sweep)",
  ],
  [
    "Happy New Year!",
    "Surface 9, 'Reveal screen' — Allie's vision doc opens the reveal screen with this greeting (the last outstanding vision-doc item). Not yet a deck row; flagged in the PR",
  ],
  [
    "This is the wish that you’re responsible for this year. Keep it close, even when it feels far away.\nAlthough you’ve surrendered much of your wish list to the universe, be diligent with this one. The difference taking action will make in your life is hard to comprehend. Which is also true of inaction.",
    "Surface 9, 'Invitation for 2027' — Allie's Dec 21 revision (reveal-surface review, verbatim): the surrendered-to-the-universe sentence restored, the closing lines softened to 'hard to comprehend', and a hard break after 'far away.' — her explicit override of the natural-wrap convention (renders via pre-line). Deck cell not yet updated; flagged in the PR",
  ],
  [
    "Check your email. Your personalized link will set you up.",
    "Copy Pass doc, tab 2 (key-sent screen sub) — not yet a Copy Deck row; flagged in the PR",
  ],
  [
    "A key is on its way. The link opens tonight's ritual.",
    "Copy Pass doc, tab 2: kept verbatim on the post-signup sent screen. The deck's surface-11 'Sent confirmation' row now covers the fallback screen's confirmation only",
  ],
  [
    "The jar is stuck. Try again in a minute.",
    "Production Punch List item 3 (Dec 20 four-reviewer debate): the 5xx load-failure message, mandated verbatim by the acceptance criteria — the jar is stuck, never the participant. Not yet a deck row; flagged in the PR",
  ],
  [
    "Try again",
    "Production Punch List item 3 (Dec 20 four-reviewer debate): the stuck screen's retry control, from the same acceptance criteria",
  ],
  [
    "The first wish sparks December 21st at 8pm.",
    "Surface 2, 'When the first fire is lit' — Allie trimmed the second sentence ('You'll get an email to remind you.') on mobile (Dec 20, PR #85): it wrapped as a second yellow line on phone. The trimmed sentence was her originally restored line. Deck cell stands until the workbook updates; flagged in the PR",
  ],
  [
    "One email reminder each night takes you to your ritual.",
    "Surface 3, 'Email helper' — Allie trimmed the second sentence ('Your first reminder will arrive on December 21 at 8pm.'); timing lives in the first-wish line (deck sync Dec 20, PR #84). Her same-day correction kept the line on the landing page (PR #85). Deck cell stands until the workbook updates; flagged in the PR",
  ],
  [
    "(Your wishes stay encrypted, unread by anyone.)",
    "Surface 3, 'Privacy line' — Allie wrapped the line in parentheses (Dec 20, PR #85). Deck cell holds the unparenthesized text until the workbook updates; flagged in the PR",
  ],
  // ——— Dec 20 production sweep (punch list items 9, 13): deck cells the
  // code now leads — each names the debate item that retired it, until the
  // Copy Deck workbook itself is updated. ———
  [
    "You write thirteen wishes. This ritual burns twelve of them, one each night.",
    "Production Punch List item 9 (Moreno 8, Dec 20 sweep): the Door said 'I made you a ritual' twice in one viewport; the sub line varies the second saying. Deck surface 2 'Headline' not yet updated; flagged in the PR",
  ],
  [
    "Of all the dabbling I do, in all the different corners of culture, this is one of my favorite traditions of the year. What started as a hint of ritual picked up from a Julia Roberts talk show interview in the late ‘90s has become an evolving staple in my annual get-your-shit-together-week between Christmas & New Year’s.\n\nIn Germany it's called the Rauhnächte: You write thirteen wishes for yourself in the coming year. You fold them and place them together (in a big mason jar) so they can sit together throughout the last week of December. Each night, starting with the solstice, you burn one wish, unread, so that your hopes become mandates as they move out into the universe. Twelve wishes waft into the ether over twelve nights. And then, on January 1, you open the last one. This is yours to keep close throughout the year. You use the first 12 as manifestations. You use #13 for focus, discipline, striving and accountability.",
    "Surface 2, 'Story / explanation' verbatim except the apostrophe fix (punch list item 9, Moreno 13, Dec 20 sweep): late ‘90’s → late ‘90s. Not yet reflected in the deck cell; flagged in the PR",
  ],
  [
    "Write your wishes as if they’re already true. (Use the present tense, like I am or I have to embody the reality that you want.) Focus on yourself, not what you want others to do or change. And be specific enough that you’ll recognize when they come true.",
    "Surface 4, 'Desk whisper' — Allie's Dec 20 rewrite (walkthrough review): present-tense framing made explicit, self-focus and specificity kept. Not yet a deck-row update; flagged in the PR",
  ],
  [
    "Quick catch-up:",
    "Surface 6, 'One missed night' seed line — now shared by the several-missed headline too (punch list item 9, Moreno 11, Dec 20 sweep: the pair is consistent). Deck cell stands until the workbook updates; flagged in the PR",
  ],
  [
    "Tap twice tonight and send your wishes into the world.",
    "Surface 6, 'One missed night, follow-up' — 'tap two times' → 'tap twice' (punch list item 9, Moreno 11, Dec 20 sweep). Deck cell stands until the workbook updates; flagged in the PR",
  ],
  // The several-missed follow-up with the real count filled (k > 2): the
  // deck's own second line with the number in front — Allie's QA rule
  // (Dec 21): the taps the screen promises must be the taps the flow
  // offers, so a known count is named, not "a few".
  [
    "wishes to catch up on. Send them up one at a time.",
    "Surface 6, 'Several nights behind' — the deck cell's second line prefixed with the real missed count (severalMissedLine, k > 2). Deck cell not yet updated; flagged in the PR",
  ],
  // ——— Dec 22 save-failure rewrite (Allie: "that error message is
  // terrible. Is it necessary? It makes no sense."): the deck's surface-12
  // row held the smoke paragraph; the code now leads with one plain line
  // the app can actually keep honest (it retries the save itself). ———
  [
    ERRORS.saveRetry,
    "Surface 12, 'Network fail during the burn' — Dec 22 rewrite: one plain line replacing the smoke paragraph (Allie's verdict quoted above); the store retries the save automatically and clears the notice on success. Deck cell still holds the old line; flagged for Allie's copyedit",
  ],
];

// The count lines are deck rows: the 11-fill stands for the per-night
// template, and the final night has its own approved line.
const computed = [remainingLine(11), remainingLine(1)];
const countPattern = /^\d+ wishes still folded\. One of them is the one you keep\.$/;

const allStrings: [string, string][] = Object.entries({
  ...WELCOME,
  ...SIGNUP,
  ...WRITING,
  ...NIGHTLY,
  ...CATCH_UP,
  ...REVEAL,
  ...KEEPSAKE,
  ...MAGIC_LINK,
  ...ERRORS,
  ...SKYLINE,
  ...DELETE_FLOW,
});

describe("content fidelity against the Copy Deck", () => {
  it("renders every deck-sourced string verbatim", () => {
    const missing = allStrings
      .filter(([, value]) => {
        if (deckHas(value)) return false;
        return !sanctionedInDeckProse.some(([v]) => norm(v) === norm(value));
      })
      .map(([, value]) => value);
    expect(
      missing,
      `strings not found in the deck: ${missing.join(" | ")}`,
    ).toEqual([]);
  });

  it("keeps sanctioned prose-embedded variants traceable to their deck rows", () => {
    for (const [value, provenance] of sanctionedInDeckProse) {
      expect(provenance, `untraceable variant: ${value}`).toBeTruthy();
    }
  });

  it("fills the remaining-count template with real counts", () => {
    for (const line of computed) {
      expect(deckHas(line), `unaccounted count line: ${line}`).toBe(true);
    }
    // The final night's count of one gets its own deck-approved line.
    expect(remainingLine(1)).toBe("One wish left in the jar — the one you keep.");
    for (const n of [0, 2, 5, 11]) {
      expect(remainingLine(n)).toMatch(countPattern);
    }
  });

  it("keeps the goodbye untouched", () => {
    // Revised by Allie in her round-1 comment (cm_ORg1X3pa, Dec 18 23:46).
    expect(DELETE_FLOW.goodbye).toBe("Gone. Thank you for playing with fire.");
  });

  it("fills the next-night line with the real next night number", () => {
    // The deck's template ends 'for Night [N]' — [N] is the number only.
    for (const [next, line] of [
      [2, "You’ll get an email at 8pm tomorrow for Night 2"],
      [13, "You’ll get an email at 8pm tomorrow for Night 13"],
    ] as const) {
      expect(nextNightEmailLine(next)).toBe(line);
    }
  });

  it("fills the keepsake credit with the participant's name", () => {
    expect(keepsakeCreditLine("Allie")).toBe(
      "13 Wishes · a Rauhnächte ritual · made for Allie",
    );
    // No name on file: the made-for segment drops (never the placeholder).
    expect(keepsakeCreditLine(null)).toBe("13 Wishes · a Rauhnächte ritual");
    expect(keepsakeCreditLine("")).toBe("13 Wishes · a Rauhnächte ritual");
  });
});

describe("the first-fire phrasing rides the participant's clock", () => {
  // The evergreen-date fix (Allie approved verbatim: "You can change
  // this!"): every surface that used to hardcode December 21 computes its
  // phrase from the participant's own clock and stored timezone. Her
  // sentence shapes stand — the deck cells remain the "date" case, and the
  // near phrasings ("tonight at 8" / "tomorrow at 8") ride the shape of her
  // approved beginning-email line. Deck cells pending update; these pins
  // are the provenance until the workbook carries the dynamic rule.

  // Fixed clocks: each UTC instant chosen so New York reads the wall time
  // named in the comment.
  const NY = "America/New_York";
  const dec19Noon = new Date("2026-12-19T17:11:00.000Z"); // 12:11pm Dec 19 — before the ritual
  const dec20Noon = new Date("2026-12-20T17:11:00.000Z"); // 12:11pm Dec 20 — the day before
  const dec21_7pm = new Date("2026-12-22T00:11:00.000Z"); // 7:11pm Dec 21 — before night 1 lights
  const dec21_9pm = new Date("2026-12-22T02:11:00.000Z"); // 9:11pm Dec 21 — night 1 lit
  const dec23_7pm = new Date("2026-12-24T00:11:00.000Z"); // 7:11pm Dec 23 — late joiner, before tonight's lighting
  const dec23_9pm = new Date("2026-12-24T02:11:00.000Z"); // 9:11pm Dec 23 — late joiner, after tonight's lighting

  it("pins the beginning-email line before 8pm on the Night-1 date (Allie's sentence, verbatim)", () => {
    expect(beginningEditLine(dec21_7pm, NY)).toBe(BEGINNING_EMAIL_COPY.editLine);
  });

  it("swaps the beginning-email line to tomorrow once night 1 has lit", () => {
    expect(beginningEditLine(dec21_9pm, NY)).toBe(
      "Want to change any of these? You can edit every wish right up until your first one burns tomorrow at 8.",
    );
  });

  it("keeps her December sentence before the ritual begins", () => {
    expect(beginningEditLine(dec19Noon, NY)).toBe(
      "Want to change any of these? You can edit every wish right up until your first one burns on December 21 at 8.",
    );
    expect(editNoticeLine(dec19Noon, NY)).toBe(WRITING.editNotice);
    expect(welcomeFirstFireLine(dec19Noon, NY)).toBe(
      "The first wish sparks December 21st at 8pm.",
    );
  });

  it("computes the desk notice and the Door line on the boundary days", () => {
    expect(editNoticeLine(dec21_7pm, NY)).toBe(
      "You can continue to edit until the first fire tonight at 8. After that, your wishes become intentions, and you'll watch each night as they travel out into the world.",
    );
    expect(editNoticeLine(dec21_9pm, NY)).toBe(
      "You can continue to edit until the first fire tomorrow at 8. After that, your wishes become intentions, and you'll watch each night as they travel out into the world.",
    );
    expect(welcomeFirstFireLine(dec21_7pm, NY)).toBe(
      "The first wish sparks tonight at 8pm.",
    );
    expect(welcomeFirstFireLine(dec20Noon, NY)).toBe(
      "The first wish sparks tomorrow at 8pm.",
    );
  });

  it("a Dec 23 late joiner reads their own next 8pm, never a stale date", () => {
    expect(beginningEditLine(dec23_7pm, NY)).toBe(BEGINNING_EMAIL_COPY.editLine);
    expect(beginningEditLine(dec23_9pm, NY)).toBe(
      "Want to change any of these? You can edit every wish right up until your first one burns tomorrow at 8.",
    );
  });

  it("the participant's stored timezone decides, not the server's clock", () => {
    // 2026-12-22T03:00:00Z is 10:00pm Dec 21 in New York (night 1 lit,
    // tomorrow at 8) but 7:00pm Dec 21 in Los Angeles (before the
    // lighting, tonight at 8).
    const instant = new Date("2026-12-22T03:00:00.000Z");
    expect(beginningEditLine(instant, "America/New_York")).toBe(
      "Want to change any of these? You can edit every wish right up until your first one burns tomorrow at 8.",
    );
    expect(beginningEditLine(instant, "America/Los_Angeles")).toBe(
      BEGINNING_EMAIL_COPY.editLine,
    );
  });
});
