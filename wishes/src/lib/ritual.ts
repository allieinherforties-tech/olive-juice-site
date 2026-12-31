import { NIGHT_COUNT } from "./nights";

/** A wish slip. Content lives only until burned — the server nulls it in the
 *  burn transaction (D2); the client mirrors that by dropping it on burn. */
export interface Wish {
  ordinal: number; // 1–13
  content: string;
  status: "writing" | "sealed" | "burned" | "kept";
}

export interface RitualState {
  firstName: string;
  wishes: Wish[];
  /** ISO instant the jar sealed (first burn night arrived). */
  sealedAt: string | null;
  /** Ordinals burned so far, in burn order. */
  burnedOrdinals: number[];
  /** Ordinal of the kept (13th) wish once revealed. */
  revealedOrdinal: number | null;
  /**
   * Coarse city key for the skyline view (spec D5). Resolved once from
   * IP-derived geo headers at signup, corrected via the one-tap picker.
   * Null (pre-D5 stored states, resolution failure) means Big Sky.
   */
  cityKey: string | null;
}

export const BURN_NIGHTS = NIGHT_COUNT - 1; // 12

/**
 * The fixed burn order: a hand-picked shuffle of ordinals 1–12, committed as
 * a literal so every participant burns in the same sequence (wishes must not
 * burn in written order). The 13th wish is the keeper and is deliberately
 * absent — it never burns.
 */
export const BURN_ORDER: readonly number[] = [
  7, 3, 11, 5, 1, 9, 4, 12, 6, 10, 2, 8,
];

export function emptyState(): RitualState {
  return {
    firstName: "",
    wishes: [],
    sealedAt: null,
    burnedOrdinals: [],
    revealedOrdinal: null,
    cityKey: null,
  };
}

/** The one next action the screen shows — no navigation to learn. */
export type NextAction =
  | "write" // jar not sealed: finish the thirteen slips
  | "catch-up" // sealed, behind the calendar: burn the next waiting wish in burn order
  | "burn" // sealed, on pace: tonight's burn
  | "reveal" // twelve burns done and the reveal night lit (night 12, Jan 1 8pm)
  | "wait"; // everything written, nothing owed, no burn open yet

/**
 * Which action is next, given the state and tonight's ritual night number
 * (0 before the first burn, 13 on reveal night — see nights.ts).
 */
export function nextAction(state: RitualState, night: number): NextAction {
  const allWritten = state.wishes.length === NIGHT_COUNT;
  if (!allWritten) return "write";
  const burned = state.burnedOrdinals.length;
  // Allie's Dec 31 spec change: the keeper unlocks on night TWELVE —
  // local Jan 1 at 8pm, one night earlier than the calendar's reveal —
  // once the twelve burns are done. isRevealOpen (nights.ts) carries the
  // clock-and-burns gate the screen and the server both read; a
  // participant behind on burns takes the catch-up flow first and meets
  // the keepsake only after burning down to the final wish.
  if (burned >= BURN_NIGHTS) {
    return night >= NIGHT_COUNT - 1 ? "reveal" : "wait";
  }
  // Hard gate (spec): nothing burns before the first fire lights — a
  // sealed jar waits out the pre-ritual days (night 0).
  if (night < 1) return "wait";
  // Behind the lighting: a missed night's wish burns inside the night
  // that is now lit — next in the fixed burn order, one flame at a time.
  return burned < night - 1 ? "catch-up" : "burn";
}

/** Wishes still folded and burnable, next in the fixed burn order first
 *  (BURN_ORDER — not written order). The 13th wish is the kept one — it
 *  never burns, so it never waits in the rotation. Catch-up burns the head
 *  of this list too, so it inherits the same order. */
export function waitingWishes(state: RitualState): Wish[] {
  const burned = new Set(state.burnedOrdinals);
  const waiting = state.wishes.filter(
    (w) => w.status === "sealed" && !burned.has(w.ordinal) && w.ordinal < NIGHT_COUNT,
  );
  // Walk the fixed burn order; the head of the result is always the next
  // burn, on pace or catching up alike.
  return BURN_ORDER.flatMap((ordinal) => waiting.filter((w) => w.ordinal === ordinal));
}

/** Past-due burns: nights that closed without their fire. */
export function catchUpCount(state: RitualState, night: number): number {
  return Math.max(0, night - 1 - state.burnedOrdinals.length);
}

/**
 * The condensed catch-up session's size, read from the state the session
 * OPENS on: every wish the missed nights owe (never tonight's own), bounded
 * by the burnable pile. The caller must freeze this for the session's
 * length — the live owed count shrinks with every landed burn, so
 * recomputing it mid-session settles a k-night sequence one wish early.
 * Pure so the k arithmetic is testable apart from the component.
 */
export function catchUpSessionSize(
  state: RitualState,
  night: number,
): number {
  return Math.max(
    1,
    Math.min(catchUpCount(state, night), waitingWishes(state).length),
  );
}

/**
 * The server-side burn guard (api/ritual/route.ts), as a pure function so
 * the rule is testable apart from the route. Allie's QA rule: the UI must
 * not offer an extra tap, and the server must refuse one. A sealed-state
 * PUT's new burns are rejected when any of these holds:
 *
 *   - an ordinal is outside the burnable range 1–BURN_NIGHTS (the 13th
 *     wish is the keeper and can never burn — not even by a crafted PUT),
 *   - the burns would exceed the twelve burnable wishes, or
 *   - the burns would exceed `maxTotalBurns` — the nights that have
 *     lit, tonight's own wish included (night) in production; the
 *     staging time machine (BURN_PREVIEW=1) passes BURN_NIGHTS,
 *     standing the calendar clause down while the other two still hold.
 */
export function rejectedBurns(
  current: RitualState,
  incomingBurnedOrdinals: number[],
  maxTotalBurns: number,
): boolean {
  const fresh = incomingBurnedOrdinals.filter(
    (b) => Number.isInteger(b) && !current.burnedOrdinals.includes(b),
  );
  if (fresh.some((b) => b < 1 || b > BURN_NIGHTS)) return true;
  const total = current.burnedOrdinals.length + fresh.length;
  return total > BURN_NIGHTS || total > maxTotalBurns;
}

/**
 * The read seam for sealed content (Allie's Dec 24 report): a sealed
 * slip's words never travel to the client — the jar is sealed, the
 * beginning email holds her copy, and the app itself shows nothing. The
 * one exception is the keeper (ordinal 13, never burned): its text is
 * served once the reveal is open — twelve burns done and night twelve
 * lit (local Jan 1 8pm), the same isRevealOpen definition the client
 * gates the screen on — so the keepsake renders on a fresh load as well
 * as in the session that landed the twelfth burn. (meta.revealedOrdinal
 * has no writer anywhere in the app — the route persists it if a client
 * sends it, and none does — so it cannot be the gate.) Pure so the
 * redaction rule is testable apart from the route.
 */
export function redactWishContent(
  wish: { ordinal: number; content: string | null; status: Wish["status"] },
  burnedCount: number,
  revealOpen = true,
): string {
  // A burned wish's content is null server-side; the client mirrors
  // applyBurn by carrying an empty string in the burned slot.
  if (wish.status === "burned") return "";
  // The exemption is the KEEPER'S alone, and only with the twelve burns
  // done and the reveal night lit (revealOpen) — never a sealed slip
  // in general.
  const keeperRevealed =
    wish.ordinal === NIGHT_COUNT && burnedCount >= BURN_NIGHTS && revealOpen;
  if (wish.status === "sealed" && !keeperRevealed) return "";
  return wish.content ?? "";
}

/**
 * Redaction-aware no-edit (seal redaction, Dec 24): a client-sent EMPTY
 * content for a slip the server holds SEALED (unburned) is the client
 * mirroring the redacted GET state — never an edit attempt, never a
 * write. Any non-empty difference on sealed content stays an edit.
 * Pure so both the 409 guard and the edit-window write path can share
 * the rule.
 */
export function isRedactionEcho(
  incoming: { content: string },
  server: Pick<Wish, "status">,
): boolean {
  return incoming.content === "" && server.status === "sealed";
}

/**
 * Record a burn. The wish's content is dropped in the same step — the client
 * never keeps text the server has already nulled. Pure: returns a new state.
 */
export function applyBurn(state: RitualState, ordinal: number): RitualState {
  if (state.burnedOrdinals.includes(ordinal)) {
    throw new Error(`Wish ${ordinal} was already burned — nothing burns twice`);
  }
  const wish = state.wishes.find((w) => w.ordinal === ordinal);
  if (!wish || wish.status !== "sealed") {
    throw new Error(`Wish ${ordinal} is not sealed and cannot burn`);
  }
  return {
    ...state,
    wishes: state.wishes.map((w) =>
      w.ordinal === ordinal ? { ...w, content: "", status: "burned" } : w,
    ),
    burnedOrdinals: [...state.burnedOrdinals, ordinal],
  };
}

/** The kept wish: the last one standing, readable only after the reveal gate. */
export function keptWish(state: RitualState): Wish | undefined {
  return state.wishes.find((w) => w.ordinal === NIGHT_COUNT);
}

/** Seal the jar: wishes lock, content stays editable never again. */
export function applySeal(state: RitualState, at: string): RitualState {
  if (state.sealedAt) return state;
  return {
    ...state,
    sealedAt: at,
    wishes: state.wishes.map((w) =>
      w.status === "writing" ? { ...w, status: "sealed" } : w,
    ),
  };
}

/**
 * The post-seal edit window (Allie's Dec 21 review): a sealed jar's
 * thirteen wishes stay editable until Night 1's burn ceremony completes —
 * the first burn record closes it for every slip at once. The participant-
 * local 8pm boundary rides the burn guard, not this check: nothing can
 * burn before night 1 lights (maxTotalBurns = night − 1), so a zero-burn
 * sealed jar IS a jar whose Night 1 ceremony has not completed.
 */
export function editWindowOpen(
  state: Pick<RitualState, "sealedAt" | "burnedOrdinals">,
): boolean {
  return state.sealedAt !== null && state.burnedOrdinals.length === 0;
}

/**
 * Which wishes an incoming sealed-state PUT would edit ILLEGALLY — the
 * server-side guard (api/ritual/route.ts), as a pure function so the rule
 * is testable apart from the route. Allie's Dec 21 review opened a
 * post-seal edit window (editWindowOpen): while it stands, content edits
 * are legal and only these are rejected —
 *
 *   - any content change to a slip the server already burned (within the
 *     window nothing is burned yet, so this fires only for crafted
 *     requests — belt and suspenders), and
 *   - every content edit once the window is closed (the first burn's
 *     ceremony seals the jar's words for good — the original spec
 *     invariant), and
 *   - nothing at all for an EMPTY content on a still-sealed slip — that
 *     is the client mirroring the redacted GET (isRedactionEcho), not an
 *     edit. The route passes the UNREDACTED server truth as `current`,
 *     so a pre-redaction client's full content still compares equal.
 *
 * A content difference is an edit UNLESS:
 *   - the ordinal is in the same PUT's burnedOrdinals (the burn drops the
 *     text by design — client and server both), or
 *   - the server already burned it (content is null there; the client
 *     mirrors it as the empty string).
 * Anything else rejected here means a 409.
 */
export function rejectedSealedEdits(
  current: RitualState,
  incoming: {
    wishes: Array<{ ordinal: number; content: string }>;
    burnedOrdinals: number[];
  },
): number[] {
  const burning = new Set(incoming.burnedOrdinals);
  const edited: number[] = [];
  for (const wish of incoming.wishes) {
    const before = current.wishes.find((c) => c.ordinal === wish.ordinal);
    if (!before || before.content === wish.content) continue;
    // The burn's own content drop is part of the transition, never an
    // edit — both in the same PUT (burning) and as a replayed PUT that
    // still carries pre-burn text for a slip the server already burned.
    if (burning.has(wish.ordinal)) continue;
    if (current.burnedOrdinals.includes(wish.ordinal)) continue;
    // Redaction-aware: an empty content for a sealed slip mirrors the
    // redacted GET (isRedactionEcho) — no edit, no 409.
    if (isRedactionEcho(wish, before)) continue;
    // Belt and suspenders: a slip already burned is never editable, no
    // matter what else is true (within the window nothing is burned, so
    // a status-burned slip with zero recorded burns is a crafted request
    // against an inconsistent snapshot).
    if (before.status === "burned") {
      edited.push(wish.ordinal);
      continue;
    }
    if (editWindowOpen(current)) continue;
    edited.push(wish.ordinal);
  }
  return edited;
}
