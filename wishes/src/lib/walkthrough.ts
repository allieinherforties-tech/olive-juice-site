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
 *  The thirteenth is the keeper, so it reads as a Jan 1 intention. */
export const SAMPLE_WISHES: readonly string[] = [
  "I am open to good news that finds me first.",
  "I am money that arrives easily and leaves gently.",
  "I am work that feeds the family and the spirit alike.",
  "I am a home that holds us and whoever knocks.",
  "I am health that carries me up the hill without stopping.",
  "I am friendships that outlast the paint drying.",
  "I am a calendar with room for the unplanned.",
  "I am generosity I can comfortably afford.",
  "I am clients who pay on time and stay for years.",
  "I am rest that arrives without guilt.",
  "I am luck that shows up early and stays late.",
  "I am a table full of people I love.",
  "I am already enough, and still becoming.",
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
    note: "The invitation after the fade: door line, first-fire line, Begin, story link. Begin reveals the signup form; submitting does nothing.",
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
    note: "Allie's corrected order, whole: the jar arms on arrival and waits for the pick, the match then strikes itself alight on the brass box (fluid, one gesture — the spark is the hero), and the chosen slip burns to its star. Open and pick — the strike plays for the wish you chose.",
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
    note: "One star up, the remaining count ticked down.",
    available: true,
  },
  {
    id: "post-burn-final-night",
    title: "Post-burn — final night",
    note: "The twelfth burn done: one slip left, the keeper's remaining line.",
    available: true,
  },
  {
    id: "night-sky-2",
    title: "Night sky — two stars",
    note: "The night-2 sky: the second star landed in its own place beside the first (deterministic, city-keyed) — the accumulation Allie asked to see.",
    available: true,
  },
  {
    id: "night-sky-3",
    title: "Night sky — three stars",
    note: "The night-3 sky: a third star in a third place, the first two unmoved — every participant on the same night sees this same sky.",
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
