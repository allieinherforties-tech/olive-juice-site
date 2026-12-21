/**
 * Email copy, sourced verbatim from the Copy Deck (workbook wb_pDW9VH6S,
 * sheet sh_uNhlflEW — read fresh at build time; this file was written from
 * the deck as of Dec 18, 2026). The content-fidelity principle: the deck is
 * the source of truth, and the snapshot tests diff this module against it,
 * so a copyedit that lands mid-build shows up as a loud test failure, not
 * silent drift.
 *
 * Rows the deck flags as Allie's open calls are honored as written and
 * listed in the PR; none block the engine.
 */

export interface EmailCopy {
  subject: string;
  body: string;
}

/** The with-name variant, when the deck provides one; null means base only. */
export interface NamedCopy {
  base: EmailCopy;
  /** Deck's "{first name}, …" variant; falls back to base when null. */
  named: EmailCopy | null;
}

/**
 * Uniform nightly subjects, Allie's rule (Dec 21, superseding the deck's
 * varied subjects): every nightly reminder reads "Night N Reminder" —
 * nights 1–12 are the nightlies, night 13 (the reveal) is "Night 13
 * Reminder" too. Onboarding and beginning subjects are not nightlies and
 * keep their own copy.
 */
export function nightlySubject(night: number): string {
  if (night < 1 || night > 13) {
    throw new Error(`nightlySubject: night ${night} out of range 1–13`);
  }
  return `Night ${night} Reminder`;
}

const nightlyBodies: readonly string[] = [
  "Your jar is sealed and waiting for you to light your first wish. Tonight one of the thirteen goes to the fire, unread, and becomes the first star in your sky.",
  "One night closer to New Year’s. Tonight another joins it. Fold, flame, done.",
  "Third night. Eleven slips folded on the sill, two stars in the dark. One tap, one flame, and the exchange goes on.",
  "Four nights in, you’re in the flow. Sit, breathe once, let it burn.",
  "Five down, seven to go. The wishes still wait their turns, and one of them waits longer than the rest.",
  "Halfway through the burn. Six wishes surrendered, six still folded, and the sky over your sill fills in a little each night.",
  "Seven flames, seven stars, and the jar still has its secrets. What tonight's slip says, only you ever knew.",
  "In the good way. Four slips stand between you and the one you keep.",
  "Nine stars now. The window looks borrowed from a planetarium.",
  "Ten wishes in the wind. Three left in the jar, and it feels lighter every night.",
  "Eleven of twelve. Tomorrow night brings the last fire. The night after that brings the one you open.",
  "Tonight brings the twelfth and final burn. When the smoke clears, one wish stays folded in the jar, and it has your name on it. Come back tomorrow night to open it.",
];

// The deck's with-name variants for nights 1–12. A null means the deck
// gives no variant and the base body is used for both.
const nightlyNamedBodies: readonly (string | null)[] = [
  "{first name}, your jar is sealed and waiting for you to light your first wish. Tonight one of the thirteen goes to the fire, unread, and becomes the first star in your sky.",
  "{first name}, one night closer to New Year’s.",
  "{first name}, a wish is ready for the fire.",
  "{first name}, by now you’re in the flow. Sit, breathe once, let it burn.",
  "{first name}, five down, seven to go.",
  "{first name}, halfway through the burn.",
  "{first name}, what tonight's slip says, only you ever knew.",
  "{first name}, in the good way. Four slips stand between you and the one you keep.",
  "{first name}, nine stars now. The window looks borrowed from a planetarium.",
  "{first name}, ten wishes in the wind.",
  "{first name}, eleven of twelve. Tomorrow night brings the last fire.",
  "{first name}, tonight brings the twelfth and final burn. One wish stays folded when the smoke clears, and it has your name on it.",
];

/** Nights 1–12, deck surface 7. Index 0 is night 1. */
export function nightlyEmail(night: number): NamedCopy {
  if (night < 1 || night > 12) {
    throw new Error(`nightlyEmail: night ${night} out of range 1–12`);
  }
  const i = night - 1;
  const namedBody = nightlyNamedBodies[i];
  const subject = nightlySubject(night);
  return {
    base: { subject, body: nightlyBodies[i] },
    named: namedBody ? { subject, body: namedBody } : null,
  };
}

/** Night 13, deck surface 8. Subject rides the uniform nightly rule. */
export function revealEmail(): NamedCopy {
  return {
    base: {
      subject: nightlySubject(13),
      body: "Twelve went into the fire, unread and out into the universe. Tonight, your thirteenth wish glows instead of burning. Come open the wish you'll keep close for 2027.",
    },
    named: {
      // Subjects never carry the name (see pick in templates.ts) — the
      // named variant changes the body only.
      subject: nightlySubject(13),
      body: "{first name}, twelve went into the fire, unread and out into the universe. Tonight, your thirteenth wish glows instead of burning. Come open the wish you'll keep close for 2027.",
    },
  };
}

/**
 * Button copy, Allie's rule (Dec 21, superseding her earlier "Let's
 * begin" for Night 1 and answering the open reveal question): every
 * nightly button — nights 1 through 13, the reveal included — simply
 * reads "Night N", matching the email's night number.
 */
export function nightlyButton(night: number): string {
  if (night < 1 || night > 13) {
    throw new Error(`nightlyButton: night ${night} out of range 1–13`);
  }
  return `Night ${night}`;
}

/**
 * Catch-up nudges, deck surface 6. The deck writes these as ritual-page
 * lines; the catch-up email reuses them verbatim as its body (flagged in
 * the PR — the deck defines no separate catch-up email subject, so the
 * subject is the night's own).
 */
export function catchUpEmail(nightsBehind: number): string {
  if (nightsBehind <= 1) {
    // One missed night: the seed line, then the follow-up. Dec 20 sweep:
    // worded exactly as the ritual screen's pair (CATCH_UP in lib/copy.ts)
    // so email and screen say the same thing.
    return "Quick catch-up:\n\nTap twice tonight and send your wishes into the world.";
  }
  return "Quick catch-up:\n\nA few nights to catch up on. Send them up one at a time.";
}

/** Magic-link fallback, deck surface 11 + expired-key line from surface 12. */
export const MAGIC_LINK_COPY = {
  // Allie's onboarding-email review (Dec 21): her subject, her period.
  subject: "Your solstice ritual is ready for you.",
  prompt: "Where should we send your key?",
  button: "Let’s goooo!",
  sent: "Your first step is to write out your 13 wishes for the year.",
  expired: "That key went stale. Keys last 48 hours, and this one sat past its welcome.",
} as const;

/**
 * The beginning email, deck surface 7a: one email at the seal holding all
 * thirteen wishes exactly as she wrote them — the deck's single exception
 * to its "no wish content" rule (nightly emails keep the rule). Body copy
 * rides Allie's Dec 21 onboarding-review rewrite, verbatim, in her two
 * paragraphs (the break after "begin their journey soon." is hers; her
 * fragments "For memories. For reference." are intentional); the wish
 * list itself is not copy — it is the participant's own words, rendered
 * one bullet per wish at the deck's list row (between her two opening
 * paragraphs and the ritual paragraph).
 */
export const BEGINNING_EMAIL_COPY = {
  // Allie's onboarding-email review (Dec 21): her subject, verbatim.
  subject: "Your thirteen wishes",
  greeting: "Hey,",
  namedGreeting: "{first name},",
  // Allie's Dec 21 rewrite, verbatim, TWO paragraphs with the break
  // exactly where she put it (after "begin their journey soon."). Her
  // fragments ("For memories. For reference.") are intentional — kept.
  // The wish list itself is not copy — it is the participant's own words,
  // rendered one bullet per wish at the deck's list row (the seam between
  // the two opening paragraphs and the ritual paragraph).
  opening:
    "Your jar is sealed! I’m so excited that you’re giving this a try. Your thirteen wishes begin their journey soon.\n\nBefore any of that happens, here they all are. For memories. For reference. For you, if you are like me, and have an ephemeral angel on one shoulder and a too-sentimental devil on the other. My devil won out and decided you might want to look back at your full list at some point.",
  closing:
    "In the nights ahead, you’ll tap a wish in your jar and watch it travel out into the universe after a match sets it on fire. On the last night, you’ll receive your charge for the year ahead.",
} as const;

/** Deck surface 14 — the footer every app email carries. */
export const EMAIL_FOOTER = {
  senderName: "13 Wishes, a gift from Allie",
  // Allie's approved footer (Dec 21 Night-1 review, verbatim — "definitely"
  // is hers): retires PR #94's "did not ask for" / "You can also opt out."
  why: "You’re getting this because Allie built you a solstice ritual that you definitely didn’t ask for. You can reply with a hello, questions, feedback... whatever strikes your fancy!",
  unsubscribe: "Or you can opt out. No hard feelings.",
} as const;

/** Fill the deck's {first name} placeholder; no name means the base copy. */
export function personalize(copy: EmailCopy, firstName: string | null): string {
  if (!firstName) return copy.body;
  return copy.body.replaceAll("{first name}", firstName);
}
