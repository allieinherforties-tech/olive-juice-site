// Copy Deck strings, verbatim from workbook wb_pDW9VH6S sheet sh_uNhlflEW.
// Round 1 of Allie's copyedit (Dec 18, 2026 comments) is integrated: her
// latest comment on a cell wins, her direct cell edits are carried over. The
// content-fidelity test diffs every string here against
// tests/fixtures/copy-deck.json, which is generated from the same resolved
// deck — drift between deck and code fails CI.
//
// Surfaces 1 (invite email), 7/8 (nightly emails), and 14 (email footer) are
// the email engine's (D6) and are intentionally absent here.

export const WELCOME = {
  headline:
    "Think about your wishes for the new year. Work with the universe to find your purpose for 2027.",
  explanation:
    "Of all the dabbling in all the corners of culture that I do, this is one of my favorite rituals of the year.\n\nIt's called the Rauhnächte: You write thirteen wishes for the year ahead. Each night from the solstice to New Year's, one of them burns, unread, and moves out into the ether. Twelve wishes go to the universe. The last one stays folded in the bowl, waiting for you until January 1.",
  whatHappensNext:
    "Between now and the first fire, write your thirteen wishes below. After that, one short email a night at 8 your time. One tap opens the bowl, the flame does the rest, and the whole thing takes under a minute.",
  firstFireLine: "The first fire lights December 21 at 8pm, your time.",
  firstFireLineLateJoiner:
    "Your first fire lights tonight, and we'll catch you up from there.",
} as const;

export const SIGNUP = {
  firstNameLabel: "First name (optional)",
  firstNameHelper: "So the nightly email can greet you by name. Worth it, I think.",
  emailLabel: "Email",
  emailHelper:
    "One email reminder each night takes you to your bowl. The first fire lights on December 21 at 8pm.",
  submit: "Light the candle",
  privacyLine:
    "Your wishes stay encrypted, unread by anyone, and one tap from deletion. We keep your name, email, timezone, and a rough city for your window view. That's the whole list.",
} as const;

export const WRITING = {
  title: "Write your thirteen wishes.",
  guidance:
    "A nudge for each one: write it like it's already true, make it about you, and keep it concrete enough that you'd know it when it showed up.",
  slipPlaceholder: "I am ...",
  save: "Fold them into the bowl",
  editNotice:
    "Keep editing until the first fire on December 21. After that the bowl seals, and the wishing is done.",
  sealedConfirmation:
    "The bowl is sealed. Twelve fires ahead, and one wish that stays folded. See you at tonight's flame.",
  sealedConfirmationLateJoiner:
    "The bowl is sealed. A few fires already passed, and the universe held your place. We'll catch you up tonight.",
} as const;

export const NIGHTLY = {
  preBurnInvitation: "A wish is waiting in the bowl on the sill.",
  burnButton: "Set it alight",
  postBurnLine: "You never saw it. You never will. The universe has it now.",
  /** Deck row is filled with the count per night ("11 wishes remain in the bowl."). */
  remainingTemplate: "11 wishes remain in the bowl.",
} as const;

export function remainingLine(count: number): string {
  return NIGHTLY.remainingTemplate.replace("11", String(count));
}

export const CATCH_UP = {
  oneMissed: "The universe waited.",
  oneMissedFollowUp:
    "Last night's wish is still folded, still unread. Give it the flame first, and tonight's after it.",
  severalMissed:
    "A few nights drifted by. The wishes held their places in the bowl, every one still unread. We'll send them up one at a time.",
  button: "Burn the first waiting wish",
} as const;

export const REVEAL = {
  headline: "This one's yours.",
  invitation:
    "This is the wish that you're responsible for this year. Keep it where you'll see it. Small steps towards a big wish accumulate with purpose.",
  saveAsImage: "Save it as an image",
  emailMeACopy: "Email me a copy",
  emailConfirmation: "Sent. Check your inbox.",
} as const;

export const KEEPSAKE = {
  wishPlaceholder: "[the wish, in their own words]",
  dateLine: "Opened January 1, 2027",
  creditLine: "13 Wishes · a Rauhnächte ritual · made by Olive Juice Digital",
} as const;

export const MAGIC_LINK = {
  prompt: "Where should we send your key?",
  button: "Send my key",
  sentConfirmation: "A key is on its way. The link opens tonight's ritual.",
} as const;

export const ERRORS = {
  expiredLink:
    "That key went stale. Keys last 48 hours, and this one sat past its welcome.",
  networkFailDuringBurn:
    "The smoke paused, and so did we. Your wish is safe in the bowl: nothing burned twice, and nothing got read. Try again when you're ready.",
} as const;

export const SKYLINE = {
  notMyView: "Not my view",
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
