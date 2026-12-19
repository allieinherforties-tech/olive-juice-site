// Copy Deck strings, verbatim from workbook wb_pDW9VH6S sheet sh_uNhlflEW.
// Round 3 of Allie's copyedit (Dec 19, 2026, her Google Doc welcome tab) is
// integrated: the welcome and writing-desk surfaces follow that tab verbatim
// (one doc typo — a stray space before 'unread' — normalized). The
// content-fidelity test diffs every string here against
// tests/fixtures/copy-deck.json, which is generated from the same resolved
// deck — drift between deck and code fails CI.
//
// Surfaces 1 (invite email), 7/8 (nightly emails), and 14 (email footer) are
// the email engine's (D6) and are intentionally absent here.

export const WELCOME = {
  // The Door (OD-4, PR A): the landing's visible invitation. Deck surface 2,
  // 'Door line' (Moreno Option 1, approved by Allie).
  doorLine: "I made you a ritual for the turn of the year.",
  // Deck surface 2, 'Story link' — opens the letter overlay.
  storyLink: "the story behind this",
  // Deck surface 1, 'Body / button label' — the CTA that reveals the
  // signup form (the deck row lives on the invite-email surface; the
  // app borrows the approved line).
  beginButton: "Begin the ritual",
  // Allie's round-3 rewrite, Dec 19, verbatim from her Google Doc welcome
  // tab (her punctuation: ‘90’s, '&'… stand as written). Deck rows and the
  // fixture carry the provenance.
  headline:
    "Think about your hopes for abundance in 2027. Work with the universe to find your focus for the new year.",
  explanation:
    "Of all the dabbling I do, in all the different corners of culture, this is one of my favorite traditions of the year. What started as a hint of ritual picked up from a Julia Roberts talk show interview in the late ‘90’s has become an evolving staple in my annual get-your-shit-together-week between Christmas & New Year’s.\n\nIn Germany it's called the Rauhnächte: You write thirteen wishes for yourself in the coming year. You fold them and place them together in a big mason jar so they can sit together throughout the last week of December. Each night, starting with the solstice, you burn one wish, unread, so that your hopes become mandates as they move out into the universe. Twelve wishes waft into the ether over twelve nights. And then, on January 1, you open the last one. This is yours to keep close throughout the year. You use the first 12 as manifestations. You use #13 for focus, discipline, striving and accountability.",
  // Left the landing in the Door (OD-4) but the deck row stands until
  // Allie retires it — copy-fidelity iterates exports, not usage.
  whatHappensNext:
    "Between now and Monday night, write your thirteen wishes for 2027 below. After that, you’ll receive one short email per night that invites you to pause and send one of them out into the world. One tap each night sparks the abundance you’ve imagined.",
  firstFireLine: "The first fire lights December 21 at 8pm, your time.",
  firstFireLineLateJoiner:
    "Your first fire lights tonight, and we'll catch you up from there.",
} as const;

export const SIGNUP = {
  firstNameLabel: "First name (optional)",
  firstNameHelper: "So the nightly email can greet you by name. (Worth it, I think.)",
  emailLabel: "Email",
  emailHelper:
    "One email reminder each night takes you to your ritual. Your first reminder will arrive on December 21 at 8pm.",
  submit: "Light the candle",
  privacyLine: "Your wishes stay encrypted, unread by anyone.",
} as const;

export const WRITING = {
  title: "Write your thirteen wishes.",
  // Deck row 'Desk whisper' (Moreno Option 1, approved) — shown once above
  // the slips in the stepper.
  deskWhisper:
    "I write mine at the kitchen table with the candle going. Yours can happen anywhere.",
  guidance:
    "A nudge for each one: write it like it's already true, make sure it's about you and not what you want others to do or change, and be specific enough that you'll know when it shows up.",
  slipPlaceholder: "I am ...",
  save: "Fold them into the jar",
  // Deck row 'Sealing whisper' (Moreno Option 1, approved) — shown at the
  // fold button; Allie may drop it after seeing it live.
  sealingWhisper:
    "The jar gathers them for the last week of December. That part matters.",
  editNotice:
    "You can continue to edit the 13 wishes until the first fire on December 21. After that, your wishes become intentions, and you'll watch each night as they travel out into the world.",
  sealedConfirmation:
    "The jar is sealed. Twelve fires ahead, and one wish that stays folded. See you at tonight's flame.",
  sealedConfirmationLateJoiner:
    "The jar is sealed. A few fires already passed, and the universe held your place. We'll catch you up tonight.",
} as const;

export const NIGHTLY = {
  preBurnInvitation: "A wish is waiting in the jar on the sill.",
  burnButton: "Set it alight",
  postBurnLine: "You never saw it. You never will. The universe has it now.",
  /** Deck row is filled with the count per night ("11 wishes still folded. …"). */
  remainingTemplate: "11 wishes still folded. One of them is the one you keep.",
  /** Deck row: Moreno's final-night variant for a count of one. */
  remainingFinalNight: "One wish left in the jar — the one you keep.",
} as const;

export function remainingLine(count: number): string {
  if (count === 1) return NIGHTLY.remainingFinalNight;
  return NIGHTLY.remainingTemplate.replace("11", String(count));
}

export const CATCH_UP = {
  oneMissed: "The universe waited.",
  oneMissedFollowUp:
    "Last night's wish is still folded, still unread. Give it the flame first, and tonight's after it.",
  severalMissed:
    "A few nights drifted by. The wishes held their places in the jar, every one still unread. We'll send them up one at a time.",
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
    "The smoke paused, and so did we. Your wish is safe in the jar: nothing burned twice, and nothing got read. Try again when you're ready.",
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
