"use client";

import { useMemo, useState } from "react";
import BurnOverlay from "@/components/BurnOverlay";
import RevealScreen from "@/components/RevealScreen";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import { CATCH_UP, NIGHTLY, remainingLine, WRITING } from "@/lib/copy";
import { fetchCityKey } from "@/lib/cityClient";
import { isRevealOpen, ritualNight } from "@/lib/nights";
import {
  applyBurn,
  applySeal,
  BURN_NIGHTS,
  catchUpCount,
  emptyState,
  keptWish,
  nextAction,
  waitingWishes,
  type RitualState,
} from "@/lib/ritual";
import { resolveSkyline } from "@/lib/skyline";
import { LocalStorageRitualStore, useRitualStore } from "@/lib/store";

const FIRST_BURN = new Date("2026-12-21T20:00:00Z");

/**
 * Gate-2 preview seam: `?night=N` overrides tonight's ritual night so the
 * reveal and late-joiner states can be previewed before their date arrives.
 * Absent or invalid, the real date rules.
 */
function previewNight(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("night");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

export default function Home() {
  const store = useMemo(() => new LocalStorageRitualStore(), []);
  const { state, ready, update } = useRitualStore(store);
  const [burning, setBurning] = useState(false);
  /** True between folding the bowl and the first completed burn. */
  const [justSealed, setJustSealed] = useState(false);

  if (!ready) return null; // hydration-safe: nothing renders before the store loads

  if (!state) {
    return (
      <WelcomeScreen
        lateJoiner={ritualNight(new Date(), FIRST_BURN) >= 1}
        onSubmit={(firstName, email) => {
          void (async () => {
            // Coarse city key only (spec D5): the server resolves the
            // edge's IP-derived geo headers; the raw IP never reaches the
            // client or the database. When D3 wires signup to the server,
            // this key lands in upsertParticipant's city_key.
            const cityKey = await fetchCityKey();
            update({ ...emptyState(), firstName, cityKey });
            void email; // email identity lands with the D3 auth flow
          })();
        }}
      />
    );
  }

  const night = previewNight() ?? ritualNight(new Date(), FIRST_BURN);
  const action = nextAction(state, night);
  const skyline = resolveSkyline(state.cityKey ?? null);
  const waiting = waitingWishes(state);
  const burned = state.burnedOrdinals.length;

  if (action === "write") {
    return (
      <WritingDesk
        initial={state.wishes.map((w) => w.content)}
        onSave={(wishes) => {
          const withWishes: RitualState = {
            ...state,
            wishes: wishes.map((content, i) => ({
              ordinal: i + 1,
              content,
              status: "writing" as const,
            })),
          };
          update(applySeal(withWishes, new Date().toISOString()));
          setJustSealed(true);
        }}
      />
    );
  }

  if (action === "reveal" && isRevealOpen(night, burned)) {
    const kept = keptWish(state);
    if (kept) {
      return (
        <RevealScreen
          wish={kept.content}
          burnedCount={burned}
          onEmailCopy={() => {
            /* D6 wires the self-email send; gated behind SENDING_ENABLED. */
          }}
        />
      );
    }
  }

  const isCatchUp = action === "catch-up";
  // Headline priority: the just-sealed confirmation, then the catch-up seed
  // line, then the nightly invitation. The "wait" state (all caught up,
  // reveal not open) shows only the remaining count — no deck line exists
  // for it; flagged in the PR.
  const headline = justSealed
    ? night >= 1
      ? WRITING.sealedConfirmationLateJoiner
      : WRITING.sealedConfirmation
    : isCatchUp
      ? CATCH_UP.oneMissed
      : action === "burn"
        ? NIGHTLY.preBurnInvitation
        : null;

  return (
    <>
      <WindowsillScene
        burnedCount={burned}
        foldedCount={waiting.length}
        skyline={skyline}
        onCityPick={(cityKey) => {
          // Correction persists through the store (the participant record
          // seam); the scene re-renders against the new city key.
          update({ ...state, cityKey });
        }}
      >
        {headline ? <p className="invitation">{headline}</p> : null}
        {isCatchUp ? (
          catchUpCount(state, night) > 1 ? (
            <p className="remaining">{CATCH_UP.severalMissed}</p>
          ) : (
            <p className="remaining">{CATCH_UP.oneMissedFollowUp}</p>
          )
        ) : null}
        {action === "burn" || action === "catch-up" ? (
          <button
            type="button"
            className="btn-gold"
            onClick={() => setBurning(true)}
            disabled={burning}
          >
            {isCatchUp ? CATCH_UP.button : NIGHTLY.burnButton}
          </button>
        ) : null}
        <p className="remaining">
          {remainingLine(Math.max(0, BURN_NIGHTS - burned))}
        </p>
      </WindowsillScene>
      {burning && waiting.length > 0 ? (
        <BurnOverlay
          onComplete={() => {
            update(applyBurn(state, waiting[0].ordinal));
            setBurning(false);
            setJustSealed(false);
          }}
        />
      ) : null}
    </>
  );
}
