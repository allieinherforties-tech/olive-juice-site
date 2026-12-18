import { NextResponse } from "next/server";
import type { WishRecord, WishStore } from "@/lib/db/store";
import { getSessionUser, newStore } from "@/lib/auth/service";
import type { RitualState } from "@/lib/ritual";
import { editedWishesWhileSealed } from "@/lib/ritual";

/**
 * The authenticated ritual state API (spec D3's server persistence seam).
 *
 * GET    — reconstruct the participant's RitualState from the store.
 * PUT    — apply a client transition, with server-side guards: edits are
 *          rejected once the bowl has sealed (the spec's immutability),
 *          burns are idempotent per ordinal, the reveal is recorded once.
 * DELETE — the one-tap deletion: every trace, one transaction.
 *
 * Auth rides the session cookie D3 issues on link consumption. No session,
 * no data: 401 and the page shows the magic-link fallback.
 */

/** Reconstruct the ritual state from the store (server-side truth). */
async function reconstructState(
  store: WishStore,
  participantId: string,
): Promise<RitualState> {
  const [participant, wishes, meta] = await Promise.all([
    store.getParticipant(participantId),
    store.getWishes(participantId),
    store.getRitualMeta(participantId),
  ]);
  return {
    firstName: participant?.firstName ?? "",
    wishes: wishes.map((w: WishRecord) => ({
      ordinal: w.ordinal,
      // A burned wish's content is null server-side; the client mirrors
      // applyBurn by carrying an empty string in the burned slot.
      content: w.content ?? "",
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
}

export async function GET(): Promise<NextResponse> {
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    const state = await reconstructState(store, session.participantId);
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
    const current = await reconstructState(store, participantId);
    const wasSealed = current.sealedAt !== null;
    const nowSealed = typeof incoming.sealedAt === "string";

    // Server-side immutability (spec invariant): once sealed, no edit path
    // exists client- or server-side. The burn is not an edit: its PUT
    // carries the emptied content and the burned ordinal together.
    if (wasSealed) {
      const edited = editedWishesWhileSealed(current, {
        wishes: incoming.wishes,
        burnedOrdinals: incoming.burnedOrdinals ?? [],
      });
      if (edited.length > 0) {
        return NextResponse.json(
          { error: "the bowl is sealed; wishes can no longer be edited" },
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
        // Without this the bowl seals in ritual_state only and no wish is
        // ever burnable — caught by the integrated E2E, not by either
        // deliverable's own mocked-boundary tests.
        await store.sealWishes(participantId);
      }
    } else {
      // Sealed: only burns and the reveal can land, validated against the
      // server's own view — never the client's.
      for (const burned of incoming.burnedOrdinals ?? []) {
        if (
          Number.isInteger(burned) &&
          !current.burnedOrdinals.includes(burned)
        ) {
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

    const state = await reconstructState(store, participantId);
    return NextResponse.json({ state });
  } finally {
    await store.close();
  }
}

/** One-tap deletion (spec promise): every trace, one action. */
export async function DELETE(): Promise<NextResponse> {
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    await store.deleteParticipant(session.participantId);
    return NextResponse.json({ deleted: true });
  } finally {
    await store.close();
  }
}
