import { firstFirePhrase } from "@/lib/copy";
import { firstFireTiming } from "@/lib/nights";

/**
 * Email copy. The nightly series rides Allie's Dec 21 body rewrite (her
 * review of the full series): every night's body is hers verbatim, curly
 * apostrophes per this file's style, and each body carries EXACTLY ONE
 * hyperlinked phrase, wrapped in «guillemets» in the source strings. The
 * markers are copy metadata, never rendered — the renderer swaps the
 * wrapped phrase for a real <a> (html) and appends the URL in
 * parentheses (text). Each night's href rides the copy itself (linkUrl)
 * so the anchor and the body can never drift apart; the URLs are hers,
 * recorded in the copy-deck fixture's link fields.
 *
 * The content-fidelity principle stands: the Copy Deck (workbook
 * wb_pDW9VH6S, sheet sh_uNhlflEW) is the source of truth, and the
 * snapshot tests diff this module against the deck fixture, so a
 * copyedit that lands mid-build shows up as a loud test failure, not
 * silent drift. Rows the deck flags as Allie's open calls are honored as
 * written and listed in the PR; none block the engine.
 */

export interface EmailCopy {
  subject: string;
  body: string;
  /** Href for the body's «»-wrapped phrase; null when the body links nothing. */
  linkUrl: string | null;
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

/** Each night's linked-phrase href, Allie's picks. Index 0 is night 1. */
const nightlyLinkUrls: readonly string[] = [
  "https://www.youtube.com/watch?v=faG8RiaANek",
  "https://media0.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2FlZ2w4cXd3N2h5ZXVlbXBmbjZibGZ1ZHR0ZDEzbHpmYWllOWdvcCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/RrkDSwBlrkGYU118oJ/giphy.gif",
  "https://www.youtube.com/watch?v=hJlwFvVrW50",
  "https://philadelphiaprintworks.com/cdn/shop/collections/Yoga_24.jpg?v=1715794064&width=1070",
  "https://getyarn.io/yarn-clip/f46eb52c-6d71-4ce7-9567-e7c54056f817",
  "https://www.youtube.com/watch?v=2ATpP9lgseM",
  "https://www.youtube.com/watch?v=TJU_HGZFjgo",
  "https://www.youtube.com/watch?v=kle2xHhRHg4",
  "https://qph.fs.quoracdn.net/main-qimg-751fff4c8841d04c082bc9e63fa852b3",
  // Her paste carried search-referral tracking params; kept verbatim,
  // percent-encoding intact (the href attribute escapes the ampersands).
  "https://www.youtube.com/watch?v=trTyxHm4H5w&time_continue=22&source_ve_path=MTM5MTE3LDIxNDI4Mw&embeds_referring_euri=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Djoke%2Bfrom%2Bfriends%2Babout%2Bthe%2Bplanetarium%2Bepisode%26oq%3Djoke%2Bfrom%2Bfriends%2Babout%2Bthe%2Bplanetarium%2B%26gs_l",
  "https://www.youtube.com/watch?v=PZidLxbMa54",
  "https://i.etsystatic.com/47372266/r/il/b535be/7025306893/il_fullxfull.7025306893_7ie8.jpg",
];

// Allie's Dec 21 series rewrite, verbatim — the «»-wrapped phrase is the
// one that becomes the night's link. Her capitals after the name clause
// (nights 6, 7, 8, 13) are intentional style; night 6 carries no comma
// after the name because she wrote none; night 8's '{Name]' typo is
// normalized to the name clause.
const nightlyBodies: readonly string[] = [
  "Your jar is «sealed and waiting for you» to light your first wish.",
  "«One night closer» to New Year’s.",
  "Another wish is ready for the fire. Tonight makes «three».",
  "By now you’re in the «flow». Sit, breathe once, let it burn.",
  "«Five stars». For your night & your year ahead.",
  "Happy Boxing Day! Keep up the «good work».",
  "A week under your belt. Over halfway there. Any way you look at it, look with «wonder».",
  "Welcome «to the week» when you’re either going to sort your entire life or meld to your couch. In a good way.",
  "Nine stars already! Your window looks borrowed from a «planetarium».",
  "Ten wishes in the wind. «Remember who you are» as you manifest who you’re going to be.",
  "11 nights already. On your way to your own celestial milestone. «Bravo».",
  "Tonight brings the «twelfth» and final burn. Next year, we’ll all use a fancy matchbox.",
];

// The deck's with-name variants for nights 1–12. A null means the line
// has no name greeting and the base body is used for both.
const nightlyNamedBodies: readonly (string | null)[] = [
  "{first name}, your jar is «sealed and waiting for you» to light your first wish.",
  "{first name}, «one night closer» to New Year’s.",
  "{first name}, another wish is ready for the fire. Tonight makes «three».",
  "{first name}, by now you’re in the «flow». Sit, breathe once, let it burn.",
  // Night 5's approved line carries no name greeting — Allie's copy, kept
  // as written; the base line serves both variants.
  null,
  "{first name} Happy Boxing Day! Keep up the «good work».",
  "{first name}, A week under your belt. Over halfway there. Any way you look at it, look with «wonder».",
  "{first name}, Welcome «to the week» when you’re either going to sort your entire life or meld to your couch. In a good way.",
  "{first name}, nine stars already! Your window looks borrowed from a «planetarium».",
  "{first name}, ten wishes in the wind. «Remember who you are» as you manifest who you’re going to be.",
  "{first name}, 11 nights already. On your way to your own celestial milestone. «Bravo».",
  "{first name}, tonight brings the «twelfth» and final burn. Next year, we’ll all use a fancy matchbox.",
];

/** Nights 1–12, deck surface 7. Index 0 is night 1. */
export function nightlyEmail(night: number): NamedCopy {
  if (night < 1 || night > 12) {
    throw new Error(`nightlyEmail: night ${night} out of range 1–12`);
  }
  const i = night - 1;
  const namedBody = nightlyNamedBodies[i];
  const subject = nightlySubject(night);
  const linkUrl = nightlyLinkUrls[i];
  return {
    base: { subject, body: nightlyBodies[i], linkUrl },
    named: namedBody ? { subject, body: namedBody, linkUrl } : null,
  };
}

/**
 * Night 13, deck surface 8 — reframed again Jan 1 (Allie's corrected
 * rule): the send is a closing intention for every participant who
 * sealed and has NOT yet viewed their keepsake, whatever their burn
 * count — including those who never played along at all. So the copy
 * can't assume any burn happened: it delivers the intention (the 13th
 * wish, waiting), points to the jar (the button's sessionless deep
 * link does that work), and gently invites them back — the ritual will
 * catch them up. It never names or quotes the wish. The linked phrase
 * rides the final-burn video. Subject still rides the uniform nightly
 * rule. Deck cell pending update; flagged in the PR.
 */
export function revealEmail(): NamedCopy {
  const revealBody =
    "Your jar still holds everything you gave it — the nights you burned and the nights you didn't — and one wish in it never burns at all. The thirteenth is yours to keep: an intention for the new year, waiting exactly where you left it. There is no rush and no score to settle; the ritual will catch you up whenever you return. And if you'd like one steady light to carry with you, «one last ember» is still burning.";
  return {
    base: {
      subject: nightlySubject(13),
      body: revealBody,
      linkUrl: "https://www.youtube.com/watch?v=t365MuktYQs",
    },
    named: {
      // Subjects never carry the name (see pick in templates.ts) — the
      // named variant changes the body only.
      subject: nightlySubject(13),
      body: `{first name}, ${revealBody}`,
      linkUrl: "https://www.youtube.com/watch?v=t365MuktYQs",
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
  // The post-seal edit invitation (Allie's Dec 21 review, approved
  // verbatim): the one call to action this keepsake email carries, linked
  // to the ritual's magic-link entry. Templates renders it below the wish
  // list with "edit every wish" hyperlinked; the edit window closes when
  // the Night 1 burn completes.
  editLine:
    "Want to change any of these? You can edit every wish right up until your first one burns tonight at 8.",
} as const;

/**
 * The beginning email's edit invitation with the true first-fire moment,
 * computed at render from the participant's stored timezone (Allie's
 * "You can change this!" approval — the evergreen-date fix). Sealing
 * before 8pm on the Night-1 date keeps her approved sentence verbatim
 * ("tonight at 8"); after, the same shape carries "tomorrow at 8"; before
 * the ritual begins, the spoken Night-1 date. A late joiner never reads
 * a stale date. Templates renders it with "edit every wish" hyperlinked.
 */
export function beginningEditLine(now: Date, timeZone: string): string {
  return BEGINNING_EMAIL_COPY.editLine.replace(
    "tonight at 8",
    firstFirePhrase(firstFireTiming(now, timeZone)),
  );
}

/** Deck surface 14 — the footer every app email carries. */
export const EMAIL_FOOTER = {
  senderName: "13 Wishes, a gift from Allie",
  // Allie's approved footer (Dec 21 Night-1 review, verbatim — "definitely"
  // is hers): retires PR #94's "did not ask for" / "You can also opt out."
  why: "You’re getting this because Allie built you a solstice ritual that you definitely didn’t ask for. You can reply with a hello, questions, feedback... whatever strikes your fancy!",
  unsubscribe: "Or you can opt out. No hard feelings.",
} as const;

/**
 * The send-to-a-friend invite email (work order OD-8). New surface, NOT a
 * Copy Deck row — flagged in the PR for Allie's copyedit, like every
 * flagged constant. One-shot by design: no reminders, no follow-ups, no
 * sweep — so no unsubscribe control either (there is nothing to
 * unsubscribe from; the work order's criterion 4). The {note} slot is
 * filled only when the participant wrote one; the rendered body must
 * never carry wish content — the types below admit none.
 *
 * The «»-wrapped phrase is the house convention for the body's one link —
 * here the plain site URL, the only URL the email may carry.
 */
export const FRIEND_INVITE_COPY = {
  subject: "A little ritual for your new year",
  bodyWithoutNote:
    "Someone you know is doing a little ritual for the turn of the year: writing thirteen wishes, burning twelve of them one by one, and keeping the thirteenth close. You can read about it «and try it yourself» here:",
  bodyWithNote:
    "{note}\n\nP.S. That «ritual» is a public one — you can try it yourself here:",
} as const;

/** Fill the deck's {first name} placeholder; no name means the base copy. */
export function personalize(copy: EmailCopy, firstName: string | null): string {
  if (!firstName) return copy.body;
  return copy.body.replaceAll("{first name}", firstName);
}
