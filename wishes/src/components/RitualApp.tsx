"use client";

import { useMemo, useState } from "react";
import BurnPreviewBar from "@/components/BurnPreviewBar";
import BurnOverlay from "@/components/BurnOverlay";
import RevealScreen from "@/components/RevealScreen";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import { CATCH_UP, NIGHTLY, remainingLine, WRITING } from "@/lib/copy";
import { fetchCityKey } from "@/lib/cityClient";
import { isRevealOpen, litNight } from "@/lib/nights";
import {
  applyBurn,
  applySeal,
  BURN_NIGHTS,
  catchUpCount,
  keptWish,
  nextAction,
  waitingWishes,
  type RitualState,
} from "@/lib/ritual";
import { previewNightOverride, stepNight } from "@/lib/burnPreview";
import { resolveSkyline, starPositions, starSeed } from "@/lib/skyline";
import { ApiRitualStore, useRitualStore } from "@/lib/store";
import { MAGIC_LINK } from "@/lib/copy";

// Not a Copy Deck row (the deck has no signup-failure surface) — flagged in
// the PR for Allie's copyedit. The deck's own labels must never double as
// error text: a bare "Email" alert identifies nothing (SC 3.3.1).
const SIGNUP_ERROR = "That didn’t send. Check the address and try again.";

/**
 * The whole ritual journey (spec D3), mounted by app/page.tsx — which also
 * decides whether the staging-only burn preview is armed. `previewEnabled`
 * is false everywhere the BURN_PREVIEW env var is absent (production), and
 * false means the ?night clock override is never read (fail closed): the
 * component renders exactly the pre-preview behavior.
 */
export default function RitualApp({
  previewEnabled,
}: {
  previewEnabled: boolean;
}) {
  // Server-backed persistence (D3): wishes live behind the authenticated
  // WishStore; a 401 load lands on the welcome/fallback flow.
  const store = useMemo(() => new ApiRitualStore(), []);
  const { state, ready, update } = useRitualStore(store);
  const [burning, setBurning] = useState(false);
  /** True between folding the bowl and the first completed burn. */
  const [justSealed, setJustSealed] = useState(false);
  /** Signup sent: the key email is on its way (or staged for preview). */
  const [signup, setSignup] = useState<{ previewLink: string | null } | null>(
    null,
  );
  const [signupError, setSignupError] = useState<string | null>(null);
  /** Staging-only clock override (?night=N, stepped via BurnPreviewBar). */
  const [nightOverride, setNightOverride] = useState<number | null>(() =>
    previewNightOverride(
      previewEnabled,
      typeof window === "undefined" ? null : window.location.search,
    ),
  );

  if (!ready) return null; // hydration-safe: nothing renders before the store loads

  // All schedule gating is participant-local (spec D5/D6): the ritual
  // runs on the device's own clock — the same IANA zone the participant
  // supplied at signup.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (!state) {
    if (signup) {
      return (
        <main className="welcome">
          <h1 className="headline">{MAGIC_LINK.sentConfirmation}</h1>
          {signup.previewLink ? (
            // Staging-only (RITUAL_PREVIEW_LINKS=true): the key link rides
            // the response so the flow is walkable before Resend exists.
            <a className="btn-gold" href={signup.previewLink}>
              Open tonight&rsquo;s ritual
            </a>
          ) : null}
        </main>
      );
    }
    return (
      <WelcomeScreen
        lateJoiner={litNight(new Date(), timeZone) >= 1}
        error={signupError}
        onSubmit={(firstName, email) => {
          void (async () => {
            // Coarse city key only (spec D5): the client asks the server's
            // /api/city for the edge-resolved key, and signup persists it
            // on the participant record. The raw IP never reaches the
            // client or the database.
            const cityKey = await fetchCityKey();
            fetch("/api/auth/signup", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                firstName,
                email,
                cityKey,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              }),
            })
              .then(async (response) => {
                if (!response.ok) throw new Error(`signup failed: ${response.status}`);
                const body = (await response.json()) as { previewLink?: string };
                setSignup({ previewLink: body.previewLink ?? null });
              })
              .catch((error: unknown) => {
                // Surfaced, not swallowed: the welcome form stays usable.
                console.error("Signup failed", error);
                setSignupError(SIGNUP_ERROR);
              });
          })();
        }}
      />
    );
  }

  const realNight = litNight(new Date(), timeZone);
  const night = nightOverride ?? realNight;
  const action = nextAction(state, night);
  const skyline = resolveSkyline(state.cityKey ?? null);
  const waiting = waitingWishes(state);
  const burned = state.burnedOrdinals.length;
  // The star the burn overlay lands in the sky: the LCG generates
  // sequentially, so the last position of a burned+1 run is exactly the
  // star the scene renders after onComplete — no pop on hand-off.
  const nextStar = starPositions(burned + 1, starSeed(skyline.id)).at(-1) ?? null;

  /** Preview-only: shift the app's view of "tonight" and mirror it in the
   *  URL so a given night survives a refresh or a shared link. */
  const setPreviewNight = (next: number | null): void => {
    setNightOverride(next);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (next === null) url.searchParams.delete("night");
    else url.searchParams.set("night", String(next));
    window.history.replaceState(null, "", url);
  };

  const previewBar = previewEnabled ? (
    <BurnPreviewBar
      night={night}
      onStep={(delta) => setPreviewNight(stepNight(night, delta))}
      onReset={() => setPreviewNight(null)}
    />
  ) : null;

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
        <>
          <RevealScreen
            wish={kept.content}
            burnedCount={burned}
            onEmailCopy={() => {
              /* D6 wires the self-email send; gated behind SENDING_ENABLED. */
            }}
          />
          {previewBar}
        </>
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
        settling={justSealed}
        burnSlot={
          burning && waiting.length > 0 ? (
            <BurnOverlay
              nextStar={nextStar}
              onComplete={() => {
                update(applyBurn(state, waiting[0].ordinal));
                setBurning(false);
                setJustSealed(false);
              }}
            />
          ) : undefined
        }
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
      {previewBar}
    </>
  );
}
