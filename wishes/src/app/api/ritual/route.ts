import { NextResponse } from "next/server";
import type { WishRecord, WishStore } from "@/lib/db/store";
import { deletionEnabled } from "@/lib/db/store";
import { getSessionUser, newStore } from "@/lib/auth/service";
import {
  buildBeginningEmail,
  sendBeginningEmailBestEffort,
} from "@/lib/email/beginning";
import type { RitualState } from "@/lib/ritual";
import {
  BURN_NIGHTS,
  editWindowOpen,
  isRedactionEcho,
  redactWishContent,
  rejectedBurns,
  rejectedSealedEdits,
} from "@/lib/ritual";
import { isRevealOpen, litNight } from "@/lib/nights";

/**
 * The authenticated ritual state API (spec D3's server persistence seam).
 *
 * GET    — reconstruct the participant's RitualState from the store.
 * PUT    — apply a client transition, with server-side guards: edits are
 *          rejected once the jar has sealed (the spec's immutability),
 *          burns are idempotent per ordinal, the reveal is recorded once.
 * DELETE — the one-tap deletion: every trace, one transaction. Walled
 *          behind DELETE_ENABLED (OD-7 D1): fail-closed 404 without it.
 *
 * Auth rides the session cookie D3 issues on link consumption. No session,
 * no data: 401 and the page shows the magic-link fallback.
 */

/**
 * Reconstruct the ritual state from the store (server-side truth).
 *
 * `redact` (the default) applies the seal-redaction read seam
 * (redactWishContent): sealed wishes' words never leave the server —
 * burned slots are empty, the keeper's text returns only when the reveal
 * is open. The PUT's guard snapshot passes `redact: false` and compares
 * incoming content against the UNREDACTED truth, so a pre-redaction
 * client's stale full content still compares equal instead of 409ing.
 */
async function reconstructStateAndMeta(
  store: WishStore,
  participantId: string,
  options: { redact?: boolean } = {},
): Promise<{
  state: RitualState;
  revealOpen: boolean;
  revealViewedAt: Date | null;
}> {
  const [participant, wishes, meta] = await Promise.all([
    store.getParticipant(participantId),
    store.getWishes(participantId),
    store.getRitualMeta(participantId),
  ]);
  const burnedCount = wishes.filter((w) => w.status === "burned").length;
  // The reveal's own precondition, on the server's clock — the same
  // isRevealOpen the client gates the screen with (twelve burns done,
  // night twelve lit — local Jan 1 8pm — in the participant's stored
  // timezone).
  const revealOpen = isRevealOpen(
    litNight(new Date(), participant?.timezone ?? "UTC"),
    burnedCount,
  );
  const state: RitualState = {
    firstName: participant?.firstName ?? "",
    wishes: wishes.map((w: WishRecord) => ({
      ordinal: w.ordinal,
      // Seal redaction (Allie's Dec 24 report): the client never sees a
      // sealed slip's words; the beginning email holds her copy.
      content: options.redact === false
        ? (w.content ?? "")
        : redactWishContent(w, burnedCount, revealOpen),
      status: w.status,
    })),
    sealedAt: meta.sealedAt ? meta.sealedAt.toISOString() : null,
    burnedOrdinals: wishes
      .filter((w) => w.status === "burned")
      .map((w) => w.ordinal)
      .sort((a, b) => a - b),
    revealedOrdinal: meta.revealedOrdinal,
    // The participant's stored city key (spec D5): the skyline survives
    // login instead of resetting to Big Sky once server state takes over.
    cityKey: participant?.cityKey ?? null,
  };
  return { state, revealOpen, revealViewedAt: meta.revealViewedAt };
}

async function reconstructState(
  store: WishStore,
  participantId: string,
  options: { redact?: boolean } = {},
): Promise<RitualState> {
  return (await reconstructStateAndMeta(store, participantId, options)).state;
}

/**
 * The keepsake's read receipt (Allie's Dec 31 reminder rule): the first
 * session response that serves the keeper's text — the GET that loads
 * the reveal screen, or the PUT response that lands the twelfth burn —
 * stamps reveal_viewed_at. The Night 13 email reads this marker and
 * skips anyone who has already met their keeper; those who finished
 * twelve burns but never opened the screen still get the reminder.
 * Idempotent: the store's coalesce never unstamps, and the stamp only
 * fires while the marker is null.
 */
async function reconstructSessionState(
  store: WishStore,
  participantId: string,
): Promise<RitualState> {
  const { state, revealOpen, revealViewedAt } =
    await reconstructStateAndMeta(store, participantId);
  if (revealOpen && revealViewedAt === null) {
    await store.saveRitualMeta(participantId, {
      revealViewedAt: new Date().toISOString(),
    });
  }
  return state;
}

export async function GET(): Promise<NextResponse> {
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    const state = await reconstructSessionState(store, session.participantId);
    return NextResponse.json({ state });
  } finally {
    await store.close();
  }
}

interface PutBody {
  state?: {
    wishes?: Array<{ ordinal: number; content: string }>;
    burnedOrdinals?: number[];
    sealedAt?: string | null;
    revealedOrdinal?: number | null;
    cityKey?: string | null;
  };
}

export async function PUT(request: Request): Promise<NextResponse> {
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    let body: PutBody;
    try {
      body = (await request.json()) as PutBody;
    } catch {
      return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
    }
    const incoming = body.state;
    if (!incoming || !Array.isArray(incoming.wishes)) {
      return NextResponse.json({ error: "state is required" }, { status: 400 });
    }

    const participantId = session.participantId;
    // The guard snapshot is the UNREDACTED truth: the sealed-edit guard
    // and the edit-window write path compare incoming content against
    // what is actually stored, never the redacted projection.
    const current = await reconstructState(store, participantId, {
      redact: false,
    });
    const wasSealed = current.sealedAt !== null;
    const nowSealed = typeof incoming.sealedAt === "string";

    // Server-side guard (Allie's Dec 21 edit window): while the window is
    // open — sealed, zero burns — content edits are legal and persist
    // below through the same encrypted save path as the Writing Desk's
    // fold. Once it closes (the first burn's ceremony), the original
    // spec invariant returns in full: no edit path exists client- or
    // server-side. A slip the server already burned is never editable —
    // within the window nothing is burned yet, so this fires only for
    // crafted requests (belt and suspenders). The burn is not an edit:
    // its PUT carries the emptied content and the burned ordinal
    // together.
    if (wasSealed) {
      const edited = rejectedSealedEdits(current, {
        wishes: incoming.wishes,
        burnedOrdinals: incoming.burnedOrdinals ?? [],
      });
      if (edited.length > 0) {
        return NextResponse.json(
          { error: "the jar is sealed; wishes can no longer be edited" },
          { status: 409 },
        );
      }
    }

    if (!wasSealed) {
      // Unsealed: persist wishes and (optionally) the seal transition.
      for (const wish of incoming.wishes) {
        if (
          !Number.isInteger(wish.ordinal) ||
          wish.ordinal < 1 ||
          wish.ordinal > 13 ||
          typeof wish.content !== "string"
        ) {
          return NextResponse.json(
            { error: "invalid wish payload" },
            { status: 400 },
          );
        }
        await store.saveWish(participantId, wish.ordinal, wish.content);
      }
      if (nowSealed) {
        await store.saveRitualMeta(participantId, {
          sealedAt: incoming.sealedAt,
        });
        // The seal persists server-side: wishes flip writing → sealed, so
        // saveWish rejects edits and burnWish accepts burns from here on.
        // Without this the jar seals in ritual_state only and no wish is
        // ever burnable — caught by the integrated E2E, not by either
        // deliverable's own mocked-boundary tests.
        await store.sealWishes(participantId);
        // The beginning email (spec OD-5): fired here because this is the
        // only point where the list is final server-side and the only
        // path that can observe the seal transition — immune to the burn
        // race any deferred send would run. Best-effort: the seal is
        // already durable, so an email failure logs loudly and the
        // response stays normal; the marker (not this request) is the
        // lock, so a retried PUT re-enters the sealed branch and never
        // re-sends. The nightly safety net retries a lost send.
        await sendBeginningEmailBestEffort({
          store,
          participantId,
          baseUrl: baseUrl(request),
        });
      }
    } else {
      // Sealed: content edits (while the edit window is open), burns, and
      // the reveal — validated against the server's own view, never the
      // client's.
      //
      // The edit window (Allie's Dec 21 review): a sealed jar with zero
      // burns persists content edits through the same encrypted store
      // path the Writing Desk's fold used. editSealedWish only writes
      // still-sealed rows, and the migration 0010 trigger closes the
      // window for any path once a burn exists.
      if (editWindowOpen(current)) {
        for (const wish of incoming.wishes) {
          if (
            !Number.isInteger(wish.ordinal) ||
            wish.ordinal < 1 ||
            wish.ordinal > 13 ||
            typeof wish.content !== "string"
          ) {
            return NextResponse.json(
              { error: "invalid wish payload" },
              { status: 400 },
            );
          }
          const before = current.wishes.find(
            (c) => c.ordinal === wish.ordinal,
          );
          if (!before || before.content === wish.content) continue;
          // Redaction-aware: an empty content for a sealed slip mirrors
          // the redacted GET — never written over the stored words.
          if (isRedactionEcho(wish, before)) continue;
          await store.editSealedWish(participantId, wish.ordinal, wish.content);
        }
      }
      //
      // Over-burn rejection (Allie's QA rule: the UI must not offer an
      // extra tap, and the server must refuse one): the burnable wishes
      // are the twelve of BURN_NIGHTS — the 13th is the keeper and never
      // burns — and a PUT may not burn more of them than the nights that
      // have actually closed. A crafted request burning all twelve on
      // night 2 is refused here with 409, not applied.
      const incomingBurns = (incoming.burnedOrdinals ?? []).filter(
        (b) => Number.isInteger(b),
      );
      // The calendar clause reads the participant's real lit night from
      // their stored timezone. The staging time machine (BURN_PREVIEW=1)
      // rides a client-side ?night override the server cannot see, so
      // under that flag alone the calendar clause stands down — the range
      // and cap clauses below still apply. Production never sets the
      // flag: fail closed, the calendar guard is fully active.
      const previewMode = process.env.BURN_PREVIEW === "1";
      const timezone = await participantTimezone(store, participantId);
      const nightNow = litNight(new Date(), timezone);
      // The calendar clause caps total burns at the nights that have LIT,
      // tonight's own wish included: wish N burns during night N's window
      // (the calendar invite's Dec 21–Jan 1 burns, the nightly copy's
      // "tonight brings the twelfth and final burn", and the Jan 1 8pm
      // keepsake all assume tonight's burn can land tonight). PR #95's
      // "nights that have closed" cap (night − 1) made the on-pace state
      // unreachable — every nightly tap 409'd, and each wish slipped a
      // night behind as a permanent "catch-up"; it also produced the
      // Dec 21 red-alert incident on Night One's window (cap 0). Staging
      // QA never caught it: the preview flag stands this clause down.
      // The staging time machine (BURN_PREVIEW=1) rides a client-side
      // ?night override the server cannot see, so under that flag alone
      // the calendar clause stands down — the range and cap clauses
      // below still apply. OD-7 D1: the lift is destructive the same
      // way Start fresh is — fail closed: without DELETE_ENABLED the
      // calendar cap stands even if BURN_PREVIEW ever leaks onto a
      // production config.
      const maxTotalBurns =
        previewMode && deletionEnabled()
          ? BURN_NIGHTS
          : Math.max(0, nightNow);
      if (rejectedBurns(current, incomingBurns, maxTotalBurns)) {
        return NextResponse.json(
          { error: "that burn is not owed tonight" },
          { status: 409 },
        );
      }
      // Idempotent replay: a PUT may re-list ordinals the server already
      // burned (the client's optimistic state leads the network). Only
      // genuinely new burns reach the store — burning a burned wish is
      // the store's BurnError, never a retry path.
      const alreadyBurned = new Set(current.burnedOrdinals);
      for (const burned of incomingBurns) {
        if (!alreadyBurned.has(burned)) {
          await store.burnWish(participantId, burned);
        }
      }
      if (
        incoming.revealedOrdinal !== undefined &&
        incoming.revealedOrdinal !== current.revealedOrdinal
      ) {
        await store.saveRitualMeta(participantId, {
          revealedOrdinal: incoming.revealedOrdinal,
        });
      }
    }

    // City-key correction (spec D5's one-tap picker, now server-backed):
    // persist whenever the incoming state carries a different key, sealed
    // or not — the skyline is display state, not ritual state.
    if (
      typeof incoming.cityKey === "string" &&
      incoming.cityKey &&
      incoming.cityKey !== current.cityKey
    ) {
      await store.setParticipantCityKey(participantId, incoming.cityKey);
    }

    // The session response serves the keeper's text once the reveal is
    // open — the same hand-off reconstructSessionState stamps the read
    // receipt on (the client renders the reveal screen from this state).
    const state = await reconstructSessionState(store, participantId);
    // Staging-only preview (spec OD-5, mirroring RITUAL_PREVIEW_LINKS):
    // BEGINNING_EMAIL_PREVIEW=true returns the rendered email in the seal
    // response so gate review can read it without Resend. Production
    // responses never contain rendered wish content — the flag is set
    // only on staging, never in production.
    if (
      process.env.BEGINNING_EMAIL_PREVIEW === "true" &&
      nowSealed &&
      !wasSealed
    ) {
      const preview = await buildBeginningEmail({
        store,
        participantId,
        baseUrl: baseUrl(request),
      });
      if (preview) {
        return NextResponse.json({ state, beginningEmailPreview: preview });
      }
    }
    return NextResponse.json({ state });
  } finally {
    await store.close();
  }
}

/**
 * The participant's stored timezone, for the server-side burn-window math:
 * the same IANA zone the signup saved (spec D5/D6 — the ritual runs on the
 * participant's own clock, never the server's). A missing row falls back
 * to UTC; the guard below then simply refuses (night 0 owes nothing),
 * fail closed.
 */
async function participantTimezone(
  store: WishStore,
  participantId: string,
): Promise<string> {
  const participant = await store.getParticipant(participantId);
  return participant?.timezone ?? "UTC";
}

function baseUrl(request: Request): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : new URL(request.url).origin)
  );
}

/** The host that served the request — the audit record's provenance. */
function hostOf(request: Request): string {
  return request.headers.get("host") ?? new URL(request.url).host;
}

/**
 * One-tap deletion (spec promise): every trace, one action — behind the
 * OD-7 wall. DELETE_ENABLED is deliberately set on the staging project
 * only; production has no deletion path at all until a participant-facing
 * flow turns one on. 404, not 403: the endpoint does not advertise
 * itself, with or without a valid session.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  // The wall (OD-7 D1) stands before the store even opens: no flag, no
  // database round trip, no session check, no trace of the route's power.
  if (!deletionEnabled()) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    // The audit record (OD-7 D4) rides the same transaction as the delete
    // — the store writes it first and the cascade cannot touch it — so
    // no commit exists in which a jar vanished unrecorded.
    await store.deleteParticipant(session.participantId, {
      sessionParticipantId: session.participantId,
      host: hostOf(request),
    });
    return NextResponse.json({ deleted: true });
  } finally {
    await store.close();
  }
}
