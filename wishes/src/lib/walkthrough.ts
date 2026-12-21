import { NIGHT_COUNT } from "./nights";

/**
 * Staging-only walkthrough (the "let Allie review page by page" seam).
 *
 * Mounted only by app/walkthrough/*, which gates on BURN_PREVIEW=1 — the
 * same staging project env var as the PR #43 burn preview, absent from
 * every production config. Fail closed: without the flag both routes
 * call notFound() and this module never loads.
 */

/**
 * The synthetic participant every walkthrough screen pretends to be.
 * Never persisted: the walkthrough renders screens from constants and
 * no-op handlers, so no store row exists for it — exactly the isolation
 * the burn preview uses.
 */
export const PREVIEW_PARTICIPANT = {
  firstName: "Preview",
  // Not a real mailbox; never leaves this module.
  email: "preview@staging",
} as const;

/** Thirteen abundance-themed placeholders in the deck's "I am ..." voice.
 *  The thirteenth is the keeper, so it reads as a Jan 1 intention.
 *  Rewritten Dec 20 (punch list item 7, Moreno 7 + Mae P5): every sample
 *  must be liftable as-is by a real person — grammatical as a first-person
 *  statement about the writer, not "I am money". Each noun-forced template
 *  became a state of the writer's life. */
export const SAMPLE_WISHES: readonly string[] = [
  "I am open to good news that finds me first.",
  "I am open to money that arrives easily and leaves gently.",
  "I am proud of work that feeds my family and my spirit.",
  "I am grateful for a home that holds us and whoever knocks.",
  "I am healthy enough to carry me up the hill without stopping.",
  "I am lucky in friendships that outlast the paint drying.",
  "I am easy about the room my calendar leaves for the unplanned.",
  "I am generous within what I can comfortably afford.",
  "I am worth clients who pay on time and stay for years.",
  "I am resting without guilt when rest is what I need.",
  "I am ready for luck that shows up early and stays late.",
  "I am happiest at a table full of people I love.",
  // Keeper swapped Dec 21 (reveal-surface review, Allie): the kept wish the
  // violet-ink keepsake typesets on the reveal screen.
  "I am joyful, even when I am tired.",
];

/** Every screen the walkthrough can jump to, in tour order. */
export type RenderableStageId =
  | "welcome-first-impression"
  | "welcome"
  | "story-overlay"
  | "writing-empty"
  | "writing-prefilled"
  | "writing-mid-stepper"
  | "writing-list"
  | "sealed"
  | "nightly-burn"
  | "strike-opener"
  | "post-burn"
  | "post-burn-final-night"
  | "night-sky-2"
  | "night-sky-3"
  | "catch-up-one"
  | "catch-up-several"
  | "magic-link-request"
  | "magic-link-sent"
  | "magic-link-expired"
  | "reveal-keepsake";

/** Surfaces the app has not built yet — listed, but never linked. */
export type UnavailableStageId = "delete-flow" | "email-preview";

export type WalkthroughStageId = RenderableStageId | UnavailableStageId;

interface StageBase {
  /** Index-page label. */
  title: string;
  /** What the jump pretends, so the reviewer knows what they are looking at. */
  note: string;
}

/** A stage with a screen to render: linked from the index. */
export interface RenderableStage extends StageBase {
  id: RenderableStageId;
  available: true;
}

/** A not-yet-built surface: shown dimmed on the index, 404s if opened. */
export interface UnavailableStage extends StageBase {
  id: UnavailableStageId;
  available: false;
}

export type WalkthroughStage = RenderableStage | UnavailableStage;

export const WALKTHROUGH_STAGES: readonly WalkthroughStage[] = [
  {
    id: "welcome-first-impression",
    title: "Welcome — first impression",
    note: "The pre-fade sky: stars, jar, candle, no words. Live, the invitation fades in after a beat or on first tap/scroll; this pin holds it for review.",
    available: true,
  },
  {
    id: "welcome",
    title: "Welcome — the Door (invitation + signup)",
    note: "The invitation after the fade, the combined page (Allie, Dec 20): door line, story link, first-fire line, and the inline signup form — no Begin step; submitting does nothing.",
    available: true,
  },
  {
    id: "story-overlay",
    title: "Welcome — story overlay",
    note: "The letter on paper: Allie's narrative verbatim, opened from 'the story behind this'. Escape or the close returns to the invitation.",
    available: true,
  },
  {
    id: "writing-empty",
    title: "Writing Desk — empty state",
    note: "The stepper's first slip, blank: the desk whisper, the Wish 1 of 13 counter, the placeholder voice, save still locked.",
    available: true,
  },
  {
    id: "writing-prefilled",
    title: "Writing Desk — first slip, 13 sample wishes",
    note: "The stepper with all thirteen sample wishes written; the first slip on screen, fold armed but writing nothing.",
    available: true,
  },
  {
    id: "writing-mid-stepper",
    title: "Writing Desk — mid-stepper",
    note: "Slip 7 of 13 on screen: earlier slips written, later ones blank, Back and Next both live. Live, Next/Back move one slip at a time.",
    available: true,
  },
  {
    id: "writing-list",
    title: "Writing Desk — show-all list",
    note: "The full thirteen-slip wall behind 'Show all': the framing guidance, every slip labelled, the fold armed with the sample wishes.",
    available: true,
  },
  {
    id: "sealed",
    title: "Sealed jar",
    note: "Just-sealed confirmation over the windowsill, thirteen slips folded.",
    available: true,
  },
  {
    id: "nightly-burn",
    title: "Nightly burn — pick → strike → star",
    note: "The nightly opener for any night: add ?night=N (1–12). Night 1: the jar arms on arrival and waits for the pick, the match then strikes itself alight on the brass box (fluid, one gesture — the spark is the hero), and the chosen slip burns to its star. Open and pick — the strike plays for the wish you chose.",
    available: true,
  },
  {
    id: "strike-opener",
    title: "Nightly burn — the strike, pinned",
    note: "The strike alone for review: the stage auto-picks on mount, so the fluid gesture plays on arrival — the drift in, the quickening scrape across the brass striker, the gold spark burst, the settle — then flows into the burn.",
    available: true,
  },
  {
    id: "post-burn",
    title: "Post-burn state",
    note: "The sky after night N's burn: add ?night=N (1–12) — N stars in their deterministic places, the earlier ones unmoved, the next-night email line for N+1. The jar follows the live rule (folded = 13 − burned).",
    available: true,
  },
  {
    id: "post-burn-final-night",
    title: "Post-burn — final night",
    note: "The twelfth burn done: the same parameterized sky at ?night=12 — one keeper slip left, the next-night line for the reveal.",
    available: true,
  },
  {
    id: "night-sky-2",
    title: "Night sky — two stars",
    note: "The night-2 sky (also ?night=2 on any sky pin): the second star landed in its own place beside the first (deterministic, city-keyed) — the accumulation Allie asked to see.",
    available: true,
  },
  {
    id: "night-sky-3",
    title: "Night sky — three stars",
    note: "The night-3 sky (also ?night=3): a third star in a third place, the first two unmoved — every participant on the same night sees this same sky.",
    available: true,
  },
  {
    id: "catch-up-one",
    title: "Catch-up — one missed night",
    note: "Behind by one: the catch-up button and follow-up line.",
    available: true,
  },
  {
    id: "catch-up-several",
    title: "Catch-up — several missed nights",
    note: "Behind by several: the several-missed seed line.",
    available: true,
  },
  {
    id: "magic-link-request",
    title: "Magic link — request",
    note: "The fallback screen every email-less visit lands on.",
    available: true,
  },
  {
    id: "magic-link-sent",
    title: "Magic link — sent",
    note: "The sent confirmation, as after a signup or a key request.",
    available: true,
  },
  {
    id: "magic-link-expired",
    title: "Magic link — expired",
    note: "The stale-key line above a fresh request form.",
    available: true,
  },
  {
    id: "reveal-keepsake",
    title: "Reveal + keepsake (Jan 1)",
    note: "The kept wish and its twelve-star keepsake canvas, together.",
    available: true,
  },
  {
    id: "delete-flow",
    title: "Delete flow (entry + confirmation)",
    note: "Not built yet — the app has no delete surface to render.",
    available: false,
  },
  {
    id: "email-preview",
    title: "Nightly email preview",
    note: "Not exposed yet — PR #43 shipped a night stepper, not an email preview.",
    available: false,
  },
];

/** The stage a /walkthrough/[stage] URL names, or null if there is none. */
export function findWalkthroughStage(id: string): WalkthroughStage | null {
  return WALKTHROUGH_STAGES.find((stage) => stage.id === id) ?? null;
}

/**
 * The fail-closed gate, as a pure function so tests can pin it: anything
 * but exactly "1" — unset, empty, "0", "true" — is off. Mirrors the
 * burn preview's `process.env.BURN_PREVIEW === "1"` check.
 */
export function walkthroughEnabled(flag: string | undefined): boolean {
  return flag === "1";
}

/** Sample wishes must cover every slip, keeper included. */
export const SAMPLE_WISH_COUNT = NIGHT_COUNT;


/* ------------------------------------------------------------------ */
/* Night parameterization (punch list item 2): every night 0–13 must   */
/* be renderable from the index without signing up. The night-sensitive */
/* pins derive their jar counts and lines from the night number, with   */
/* the live app's rule (RitualApp): foldedCount = NIGHT_COUNT − burned. */

/** The night-sensitive jar state a walkthrough screen dresses itself in. */
export interface NightSceneState {
  burnedCount: number;
  foldedCount: number;
  /** The next night's number, for the "email at 8pm tomorrow" line. */
  nextNight: number;
}

/**
 * Parse the `?night=` query param: an integer 0–13, or null for anything
 * else (absent, malformed, out of range). Null means "use the pin's
 * default night" — the parameterization never crashes a staging page.
 */
export function parseWalkthroughNight(
  value: string | string[] | undefined,
): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  // Number("") === 0 — an empty ?night= must fall back to the pin's
  // default night, not masquerade as night 0.
  if (raw === undefined || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= NIGHT_COUNT ? n : null;
}

/**
 * The catch-up pins' sequence size (?nights=K, 1–11): how many missed
 * wishes the condensed catch-up walks in one continuous session. Staging
 * walkthrough only; an absent or malformed param falls back to the pin's
 * own default.
 */
export function parseWalkthroughSequence(
  value: string | string[] | undefined,
): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 11 ? n : null;
}

/**
 * The nightly opener on night N (1–12): N−1 fires already lit, the pick
 * armed, the candle unlit until the strike earns one. Night 0 has no
 * opener (nothing burns before the first fire) and night 13's action is
 * the reveal, so this clamps into 1–12.
 */
export function openerSceneState(night: number): NightSceneState {
  const n = Math.min(Math.max(night, 1), NIGHT_COUNT - 1);
  return {
    burnedCount: n - 1,
    foldedCount: NIGHT_COUNT - (n - 1),
    nextNight: n,
  };
}

/**
 * The after-burn state on night N (1–12): N stars up, the next-night
 * email line for N+1. Night 12 leaves the keeper's single slip (13−12).
 * Clamps into 1–12 for the same reason as the opener.
 */
export function afterBurnSceneState(night: number): NightSceneState {
  const n = Math.min(Math.max(night, 1), NIGHT_COUNT - 1);
  return {
    burnedCount: n,
    foldedCount: NIGHT_COUNT - n,
    nextNight: n + 1,
  };
}

export interface NightGalleryLink {
  title: string;
  href: string;
  note: string;
}

export interface NightGalleryRow {
  /** The ritual night number, 0–13. */
  night: number;
  links: readonly NightGalleryLink[];
}

/**
 * The per-night gallery the index lists below the tour pins: one row per
 * night 0–13, every night reachable in one tap, no signup. Night 0 is
 * the sealed jar waiting for Night One; nights 1–12 get an opener and an
 * after-burn pin; night 13 is the reveal. Pure, so tests can pin that no
 * night is missing.
 */
export function nightGallery(): readonly NightGalleryRow[] {
  const rows: NightGalleryRow[] = [
    {
      night: 0,
      links: [
        {
          title: "Night 0 — sealed, waiting for Night One",
          href: "/walkthrough/sealed",
          note: "Thirteen folded slips, the sealed confirmation, no stars.",
        },
      ],
    },
  ];
  for (let night = 1; night <= NIGHT_COUNT - 1; night += 1) {
    rows.push({
      night,
      links: [
        {
          title: `Night ${night} — the opener (tap to burn)`,
          href: `/walkthrough/nightly-burn?night=${night}`,
          note: `${night - 1} stars up, the pick armed, candle unlit, the tap instruction alone.`,
        },
        {
          title: `Night ${night} — after the burn`,
          href: `/walkthrough/post-burn?night=${night}`,
          note: `${night} stars up, the next-night line for Night ${night + 1}.`,
        },
      ],
    });
  }
  rows.push({
    night: NIGHT_COUNT,
    links: [
      {
        title: "Night 13 — the reveal + keepsake",
        href: "/walkthrough/reveal-keepsake",
        note: "Twelve stars up, the keeper's slip glowing, the reveal.",
      },
    ],
  });
  return rows;
}
