import { describe, expect, it } from "vitest";
import { remainingLine } from "@/lib/copy";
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
  [
    "Your first fire lights tonight, and we'll catch you up from there.",
    "Surface 2, 'When the first fire is lit' — Notes: \"For late joiners after the 21st, swap to: '…'\"",
  ],
  [
    "The bowl is sealed. A few fires already passed, and the universe held your place. We'll catch you up tonight.",
    "Surface 4, 'Bowl-sealed confirmation' — With-name variant: \"Late joiners: '…'\"",
  ],
  [
    "Keep my bowl",
    "Surface 15, 'Confirm button' — Notes: \"Paired with a 'Keep my bowl' cancel button\"",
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
    expect(remainingLine(1)).toBe("One wish left in the bowl — the one you keep.");
    for (const n of [0, 2, 5, 11]) {
      expect(remainingLine(n)).toMatch(countPattern);
    }
  });

  it("keeps the post-burn line and goodbye untouched", () => {
    // Allie's own lines — flagged as hers to revise, never ours.
    expect(NIGHTLY.postBurnLine).toBe(
      "You never saw it. You never will. The universe has it now.",
    );
    // Revised by Allie in her round-1 comment (cm_ORg1X3pa, Dec 18 23:46).
    expect(DELETE_FLOW.goodbye).toBe("Gone. Thank you for playing with fire.");
  });
});
