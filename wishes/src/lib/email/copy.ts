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

const nightlySubjects: readonly string[] = [
  "Night 1 of 12: the first fire",
  "Night 2 of 12",
  "A wish is ready for the fire",
  "Night 4 of 12",
  "Five stars over the sill",
  "Night 6 of 12: halfway",
  "The seventh night",
  "Eight up in smoke",
  "Night 9 of 12",
  "Ten down",
  "Almost there",
  "The last fire",
];

const nightlyBodies: readonly string[] = [
  "The jar is sealed, and in it waits a wish folded by your own hand. Tonight one of the thirteen goes to the fire, unread, and becomes the first star in your sky.",
  "One slip already rides the night sky. Tonight another joins it. Fold, flame, done.",
  "Third night. Eleven slips folded on the sill, two stars in the dark. One tap, one flame, and the exchange goes on.",
  "Four nights in, the ritual knows itself. Sit, breathe once, let it burn.",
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
  "{first name}, the jar is sealed, and in it waits a wish folded by your own hand.",
  "{first name}, one slip already rides the night sky.",
  "{first name}, a wish is ready for the fire.",
  "{first name}, by now the ritual knows itself. Sit, breathe once, let it burn.",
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
  return {
    base: { subject: nightlySubjects[i], body: nightlyBodies[i] },
    named: namedBody
      ? { subject: nightlySubjects[i], body: namedBody }
      : null,
  };
}

/** Night 13, deck surface 8. */
export function revealEmail(): NamedCopy {
  return {
    base: {
      subject: "One wish is left. This one is yours to nurture.",
      body: "Twelve went into the fire, unread and out into the universe. Tonight, your thirteenth wish glows instead of burning. Come open the wish you'll keep close for 2027.",
    },
    named: {
      subject: "{first name}, one wish is left. This one is yours to nurture.",
      body: "{first name}, twelve went into the fire, unread and out into the universe. Tonight, your thirteenth wish glows instead of burning. Come open the wish you'll keep close for 2027.",
    },
  };
}

/** Button labels, deck surfaces 7–8. */
export const EMAIL_BUTTONS = {
  nightly: "Set it alight",
  reveal: "Open the last wish",
} as const;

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
  subject: "Your key to tonight's ritual",
  prompt: "Where should we send your key?",
  button: "Let’s goooo!",
  sent: "Your first step is to write out your 13 wishes for the year.",
  expired: "That key went stale. Keys last 48 hours, and this one sat past its welcome.",
} as const;

/**
 * The beginning email, deck surface 7a: one email at the seal holding all
 * thirteen wishes exactly as she wrote them — the deck's single exception
 * to its "no wish content" rule (nightly emails keep the rule). Body
 * copy rides Riley's approved draft (art_lEmlw0iK) with the two flagged
 * timing edits the fold-time seal forces; the wish list itself is not
 * copy — it is the participant's own words, inserted by the template at
 * the deck's list row (the placeholder seam between opening and closing).
 */
export const BEGINNING_EMAIL_COPY = {
  subject: "Your thirteen, to keep",
  greeting: "Hey,",
  namedGreeting: "{first name},",
  opening:
    "Your jar is sealed, and the first fire lights soon; your thirteen wishes begin their twelve nights then. Before any of that happens, here they all are, exactly as you wrote them, in the order you wrote them. This email is yours to keep.",
  closing:
    "The ritual will never tell you which wish went to the fire, or when. On the last night, the app shows you the one wish that stayed folded. Until then, the whole picture lives here.",
  lastLine:
    "Check the list before the first flame. After that, the fire does the editing.",
} as const;

/** Deck surface 14 — the footer every app email carries. */
export const EMAIL_FOOTER = {
  senderName: "13 Wishes, a gift from Allie",
  why: "You’re getting this because Allie built you a solstice ritual that you definitely did not ask for. You can reply with a hello, questions, feedback... whatever strikes your fancy!",
  unsubscribe: "You can also opt out. No hard feelings.",
} as const;

/** Fill the deck's {first name} placeholder; no name means the base copy. */
export function personalize(copy: EmailCopy, firstName: string | null): string {
  if (!firstName) return copy.body;
  return copy.body.replaceAll("{first name}", firstName);
}
