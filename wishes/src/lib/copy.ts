// Copy Deck strings, verbatim from workbook wb_pDW9VH6S sheet sh_uNhlflEW.
import { firstFireDateLabel, firstFireTiming, type FirstFireTiming } from "./nights";
// Round 3 of Allie's copyedit (Dec 19, 2026, her Google Doc welcome tab) is
// integrated: the welcome and writing-desk surfaces follow that tab verbatim
// (one doc typo — a stray space before 'unread' — normalized). The
// content-fidelity test diffs every string here against
// tests/fixtures/copy-deck.json, which is generated from the same resolved
// deck — drift between deck and code fails CI.
//
// The Dec 20 production sweep (punch list items 4, 9, 13) deliberately
// departs from four deck cells: the pick-screen lie, the Door's doubled
// line, the catch-up pair, and the apostrophe in 'late ‘90s'. Later the
// same day, Allie's landing copy replaced the Door's door line (the
// first-fire line went through two rewordings and came back verbatim);
// the door line's departure carries a sanctionedInDeckProse entry in
// tests/copyFidelity.test.ts, until the deck workbook itself is updated.
//
// Surfaces 1 (invite email), 7/8 (nightly emails), and 14 (email footer) are
// the email engine's (D6) and are intentionally absent here.

export const WELCOME = {
  // The Door (OD-4, PR A): the landing's visible invitation. Deck surface 2,
  // 'Door line' — replaced Dec 20 by Allie's landing copy (replaces
  // 'I made you a ritual for the turn of the year.'); sanctioned in
  // copyFidelity until the deck cell updates.
  doorLine: "I made you a ritual to start your new year.",
  // Deck surface 2, 'Story link' — opens the letter overlay.
  storyLink: "the story behind this",
  // Deck surface 1, 'Body / button label' — the invite email's own button
  // label. The app no longer borrows it: on the combined Door page (Allie,
  // Dec 20, supersedes PR #78's Begin-reveals-form pass) there is no Begin
  // step, and the signup submit re-adopts this line (see SIGNUP.submit).
  // Allie's round-3 rewrite, Dec 19, verbatim from her Google Doc welcome
  // tab (her '&' stands; the ‘90s apostrophe fix is the one sweep edit).
  // Deck rows and the fixture carry the provenance.
  // Deck surface 2, 'Headline' — the sub under the door line. Punch list
  // item 9 (Moreno 8, Dec 20 sweep): the Door said "I made you a ritual"
  // twice in one viewport; the door line keeps the first saying and this
  // sub answers it plainly.
  headline: "You write thirteen wishes. This ritual burns twelve of them, one each night.",
  explanation:
    "Of all the dabbling I do, in all the different corners of culture, this is one of my favorite traditions of the year. What started as a hint of ritual picked up from a Julia Roberts talk show interview in the late ‘90s has become an evolving staple in my annual get-your-shit-together-week between Christmas & New Year’s.\n\nIn Germany it's called the Rauhnächte: You write thirteen wishes for yourself in the coming year. You fold them and place them together (in a big mason jar) so they can sit together throughout the last week of December. Each night, starting with the solstice, you burn one wish, unread, so that your hopes become mandates as they move out into the universe. Twelve wishes waft into the ether over twelve nights. And then, on January 1, you open the last one. This is yours to keep close throughout the year. You use the first 12 as manifestations. You use #13 for focus, discipline, striving and accountability.",
  // Left the landing in the Door (OD-4) but the deck row stands until
  // Allie retires it — copy-fidelity iterates exports, not usage.
  whatHappensNext:
    "Between now and Monday night, write your thirteen wishes for 2027 below. After that, you’ll receive one short email per night that invites you to pause and send one of them out into the world. One tap each night sparks the abundance you’ve imagined.",
  firstFireLine:
    // The first-fire line stays on the landing (Allie, Dec 20: "this
    // first-fire line STAYS"). Her landing-copy rewording was pulled
    // back hours later ("reads weird"; then her final call restored
    // this line verbatim) — the deck cell stands unedited.
    // Trimmed on mobile (Dec 20, PR #85): the second sentence
    // ("You'll get an email to remind you.") wrapped as a second
    // yellow line on phone — cut; the deck cell stands unedited.
    "The first wish sparks December 21st at 8pm.",
  firstFireLineLateJoiner:
    // Deck surface 2 note: "For late joiners after the 21st, swap to: '…'".
    "Your first fire lights tonight, and we'll catch you up from there.",
} as const;

export const SIGNUP = {
  firstNameLabel: "First name (optional)",
  firstNameHelper: "So the nightly email can greet you by name. (Worth it, I think.)",
  emailLabel: "Email",
  emailHelper:
    // Deck sync (Dec 20, PR #84): Allie trimmed the second sentence
    // ("Your first reminder will arrive on December 21 at 8pm.") — the
    // first-wish line above already carries the timing. The deck cell
    // stands until the workbook updates; flagged in the PR.
    "One email reminder each night takes you to your ritual.",
  // Deck surface 3, 'Submit button' — Deck sync (Dec 20, PR #83 — see the
  // workbook note): Allie replaced "Light the candle" with "Begin the
  // ritual" on the combined page, the Door's own button copy (surface 1).
  // Her call resolves the deck row's own flagged concern: the candle
  // metaphor stretched across the writing step ("the metaphor stretches;
  // flag if it bothers her").
  submit: "Begin the ritual",
  privacyLine: "(Your wishes stay encrypted, unread by anyone.)",
} as const;

export const WRITING = {
  title: "Write your thirteen wishes.",
  // Deck row 'Desk whisper' — Allie's Dec 20 rewrite (walkthrough review):
  // present-tense framing made explicit, the self-focus and specificity
  // instructions kept. Wraps naturally; no hard breaks.
  guidance:
    "Write your wishes as if they’re already true. (Use the present tense, like I am or I have to embody the reality that you want.) Focus on yourself, not what you want others to do or change. And be specific enough that you’ll recognize when they come true.",
  slipPlaceholder: "I am ...",
  save: "Fold them into the jar",
  editNotice:
    "You can continue to edit until the first fire on December 21. After that, your wishes become intentions, and you'll watch each night as they travel out into the world.",
  // Deck row 'Bowl-sealed confirmation' (Dec 20 copy pass).
  sealedConfirmation: "Great job! Your jar is full. See you on Night One.",
  sealedConfirmationLateJoiner:
    "The jar is sealed. A few fires already passed, and the universe held your place. We'll catch you up tonight.",
} as const;

export const NIGHTLY = {
  // Deck row 'Pre-burn invitation'. Allie's Dec 20 Option B decision (PR
  // #74): every slip is individually tappable — the participant picks
  // which wish burns — so the copy states the true instruction. The
  // punch-list item 4 "the jar is the chooser" rationale is dead: PR
  // #75's sweep briefly restored that wording and it was reverted. No
  // exclamation marks.
  preBurnInvitation: "Tap a wish to start tonight’s ritual.",
  burnButton: "Set it alight",
  // Deck row 'Next-night line' (added Dec 20 copy pass): the one pattern
  // every "what comes next" moment uses — fill [N] with the next night
  // number. No trailing period, per the deck cell.
  nextNightEmailTemplate:
    "You’ll get an email at 8pm tomorrow for Night [N]",
  /** Deck row is filled with the count per night ("11 wishes still folded. …"). */
  remainingTemplate: "11 wishes still folded. One of them is the one you keep.",
  /** Deck row: Moreno's final-night variant for a count of one. */
  remainingFinalNight: "One wish left in the jar — the one you keep.",
} as const;

// ——— The first fire names itself (Allie's "You can change this!" approval,
// the evergreen-date fix): no surface hardcodes December 21 — each sentence
// substitutes the phrase computed from the participant's own clock
// (firstFireTiming in lib/nights). The deck-verbatim constants above remain
// the "date" case — her approved sentences before the ritual begins — and
// the near phrasings ride the same shape as her approved beginning-email
// line ("tonight at 8" / "tomorrow at 8"). Deck cells pending update;
// copyFidelity pins both phrasings at fixed clocks.

/** The first-fire moment as a sentence fragment, time included. */
export function firstFirePhrase(timing: FirstFireTiming): string {
  switch (timing) {
    case "tonight":
      return "tonight at 8";
    case "tomorrow":
      return "tomorrow at 8";
    case "date":
      return `on ${firstFireDateLabel()} at 8`;
  }
}

/**
 * The Door's first-wish line for the visitor's own clock. The deck cell
 * stands before the ritual ("date"); on the Night-1 date itself and the
 * day before, the same sentence carries the near phrase instead of the
 * calendar date. After night 1 lights, the deck's late-joiner swap takes
 * over (the caller keys that on litNight) — this function never sees it.
 */
export function welcomeFirstFireLine(now: Date, timeZone: string): string {
  const timing = firstFireTiming(now, timeZone);
  if (timing === "date") return WELCOME.firstFireLine;
  return `The first wish sparks ${firstFirePhrase(timing)}pm.`;
}

/**
 * The Writing Desk's edit notice with the true first-fire moment: her
 * sentence before the ritual (the deck cell, verbatim), the near phrase
 * inside her sentence shape once night 1 has lit — a late joiner's jar
 * stays editable only until their own next 8pm, never December 21.
 */
export function editNoticeLine(now: Date, timeZone: string): string {
  const timing = firstFireTiming(now, timeZone);
  if (timing === "date") return WRITING.editNotice;
  return WRITING.editNotice.replace(
    "until the first fire on December 21.",
    `until the first fire ${firstFirePhrase(timing)}.`,
  );
}

/** The next-night line with [N] filled: the night after the one just burned. */
export function nextNightEmailLine(nextNight: number): string {
  return NIGHTLY.nextNightEmailTemplate.replace("[N]", String(nextNight));
}

export function remainingLine(count: number): string {
  if (count === 1) return NIGHTLY.remainingFinalNight;
  return NIGHTLY.remainingTemplate.replace("11", String(count));
}

export const CATCH_UP = {
  // Deck surface 6, aligned by punch list item 9 (Moreno 11, Dec 20 sweep):
  // the one-missed and several-missed headlines now match ("Quick
  // catch-up:"), and "tap two times" became "tap twice". The deck cell
  // still reads "Tap two times" until the workbook is updated — the
  // fidelity test carries the provenance.
  oneMissed: "Quick catch-up:",
  oneMissedFollowUp:
    "Tap twice tonight and send your wishes into the world.",
  severalMissedHeadline: "Quick catch-up:",
  severalMissed:
    "A few nights to catch up on. Send them up one at a time.",
  button: "Burn the first waiting wish",
} as const;

/**
 * The several-missed follow-up with the real count filled: the deck's
 * "send them up one at a time" promise, prefixed by exactly how many
 * taps the catch-up takes — Allie's rule: if the screen asks for taps,
 * it must say how many, and the number must be the taps the flow
 * actually offers. Every k the several-missed screen can see (k ≥ 2)
 * names its count — Allie's QA rule (Dec 21): the participant must be
 * able to tell how many wishes they should have at any given time, and
 * "a few" hides the number exactly when it is knowable.
 */
export function severalMissedLine(k: number): string {
  if (k < 2) return CATCH_UP.severalMissed;
  return `${k} wishes to catch up on. Send them up one at a time.`;
}

export const REVEAL = {
  // Allie's vision doc opens the reveal screen with this greeting; it sits
  // above the violet-ink headline, which stays per her Dec 20 decision.
  greeting: "Happy New Year!",
  headline: "This one's yours.",
  // Allie's Dec 21 revision (reveal-surface review): the surrendered
  // sentence restored with "Although ... be diligent with this one", the
  // closing lines softened to "hard to comprehend", and a HARD line break
  // after 'far away.' — her explicit override of the natural-wrap
  // convention; the break renders via white-space: pre-line (see
  // RevealScreen.module.css). Copy Deck cell pending update — flagged in
  // the fixture notes.
  invitation:
    "This is the wish that you’re responsible for this year. Keep it close, even when it feels far away.\nAlthough you’ve surrendered much of your wish list to the universe, be diligent with this one. The difference taking action will make in your life is hard to comprehend. Which is also true of inaction.",
  saveAsImage: "Save it as an image",
  emailMeACopy: "Email me a copy",
  emailConfirmation: "Sent. Check your inbox.",
} as const;

/**
 * The send-to-a-friend invite (work order OD-8): the sealed jar's quiet
 * control, beside "Review my wishes" and the calendar add. New surface,
 * NOT a Copy Deck row — flagged in the PR for Allie's copyedit (the
 * flagged-constants precedent). The invite email is one-shot: no
 * reminders, no follow-ups, so its states are sent, failed, and capped —
 * nothing about scheduling or undo.
 */
export const INVITE = {
  openControl: "Send this to a friend",
  emailLabel: "Friend's email",
  noteLabel: "A note from you (optional)",
  send: "Send the invite",
  sending: "Sending…",
  sentConfirmation:
    "Sent. One email, no follow-ups — what they do next is up to them.",
  // 429 (the jar's lifetime cap) and validation failures share the
  // inline-error treatment; the cap's line says what happened without
  // promising a workaround.
  capped: "That's the last of this jar's five invites.",
  invalidEmail: "That address didn't look right. Try again?",
  failed: "The invite didn't send. Nothing is lost — try again in a minute.",
} as const;

export const KEEPSAKE = {
  wishPlaceholder: "[the wish, in their own words]",
  dateLine: "Opened January 1, 2027",
  // Deck row 'Credit line' (Dec 20 copy pass): the share image is made for
  // the participant, not branded by us — [first name] fills at render.
  creditLine: "13 Wishes · a Rauhnächte ritual · made for [first name]",
} as const;

/**
 * The keepsake credit with [first name] filled from the participant's
 * first name. No name on file: the made-for segment drops rather than
 * render the placeholder literally (the deck gives no no-name variant).
 */
export function keepsakeCreditLine(firstName: string | null): string {
  if (!firstName) return "13 Wishes · a Rauhnächte ritual";
  return KEEPSAKE.creditLine.replace("[first name]", firstName);
}

export const MAGIC_LINK = {
  // Deck surface 11 (Dec 20 copy pass: “key” → “link”).
  prompt: "Where should we send your link?",
  // The stale-key screen's own prompt (deck row 12 note, Dec 20 copy pass).
  stalePrompt: "Where should we send your new link?",
  button: "Send my link",
  // Deck surface 11 (Dec 20 deck sync): Allie's confirmation, verbatim in
  // her grouping — her first paragraph leads as the headline, her second
  // is the body line beneath it.
  sentConfirmation:
    "Check your email for a personalized link. It should arrive within a minute.",
  // Cold-start sender reputation (Dec 21): authenticated mail from
  // send.olivejuice.digital can still land in Gmail spam, so the wait
  // tells the participant how to teach the filter.
  spamNote:
    "Not there? Check spam and tap 'Not spam' so the next 13 nights land in your inbox.",
  firstStep:
    "First step is to write out your wishes. The link works for 48 hours.",
  goBack: "Wrong address? Go back.",
  // Allie's fallback support line, approved verbatim Dec 21. She chose to
  // publish her email but NOT her phone number on this publicly reachable
  // screen — 'whoever has this experience will have my #' — so the text
  // invitation stays plain words, never a link.
  supportLead: "Something still wrong? Write to Allie: ",
  supportEmail: "allie@olivejuice.digital",
  supportTail: " or, better yet, shoot her a text!",
  // Deck row 'Sent button' (added Dec 20 copy pass): the deck's rule
  // removes this control wherever it cannot click through to the
  // participant's own Writing Desk — before redemption it never can, so
  // no live surface renders it. Kept as an export only so tests can
  // assert its absence.
  sentButton: "Get started with your wishes",
} as const;

export const ERRORS = {
  expiredLink:
    "Each link lasts 48 hours. A new one helps you pick up right where you left off.",
  // Dec 22 rewrite (Allie: "that error message is terrible. Is it
  // necessary? It makes no sense."): one plain line replacing the smoke
  // paragraph, in the deck's plain error voice (cf. serverStuck). The
  // store now retries the save itself — timed, on load, on reconnect —
  // and clears this notice on success; a retry that still fails adds
  // the Retry control (ERRORS.retry).
  saveRetry:
    "Your wish didn’t save. We’re trying again — it’s still on this screen.",
  // Punch list item 3 (Dec 20 debate): the load-side server failure. A 5xx
  // is the jar's problem, never a logged-out participant — the screen that
  // shows it offers a retry that re-runs the load, and the signup flow
  // stays out of the path entirely.
  serverStuck: "The jar is stuck. Try again in a minute.",
  retry: "Try again",
} as const;

export const SKYLINE = {
  notMyView: "Update my window scene",
  pickerTitle: "Pick the view from your window",
  bigSkyLabel: "Big Sky, Montana",
} as const;

export const DELETE_FLOW = {
  entry: "Delete everything",
  confirmation:
    "This erases your thirteen wishes, your stars, and your page. The universe keeps whatever it caught, but nothing lingers here.",
  confirmButton: "Yes, erase it all",
  cancelButton: "Keep my bowl",
  goodbye: "Gone. Thank you for playing with fire.",
} as const;
