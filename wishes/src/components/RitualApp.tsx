"use client";

import { useMemo, useRef, useState } from "react";
import NightMachine from "@/components/NightMachine";
import BurnOverlay from "@/components/BurnOverlay";
import CalendarAdd from "@/components/CalendarAdd";
import FriendInvite from "@/components/FriendInvite";
import RevealScreen from "@/components/RevealScreen";
import ReviewDesk from "@/components/ReviewDesk";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import welcomeStyles from "@/components/WelcomeScreen.module.css";
import { CATCH_UP, ERRORS, NIGHTLY, WELCOME, nextNightEmailLine, remainingLine, severalMissedLine, welcomeFirstFireLine, WRITING } from "@/lib/copy";
import { fetchCityKey } from "@/lib/cityClient";
import { isRevealOpen, litNight, NIGHT_COUNT } from "@/lib/nights";
import {
  applyBurn,
  applySeal,
  catchUpCount,
  catchUpSessionSize,
  editWindowOpen,
  keptWish,
  nextAction,
  waitingWishes,
  type RitualState,
} from "@/lib/ritual";
import {
  persistedNightAnchor,
  previewNightOverride,
  stepNight,
  storeNightAnchor,
} from "@/lib/burnPreview";
import { resolveSkyline, starPositions, starSeed } from "@/lib/skyline";
import { ApiRitualStore, useRitualStore } from "@/lib/store";
import { MAGIC_LINK } from "@/lib/copy";

// Not a Copy Deck row either — flagged in the PR for Allie's copyedit:
// the deck has no signup-failure surface. (MAGIC_LINK.firstStep /
// goBack / sentButton — the sent screen's copy — live in copy.ts now.)
const SIGNUP_ERROR = "That didn’t send. Check the address and try again.";

// Not a Copy Deck row (the flagged-constants precedent): the jar screens'
// quiet entry into the post-seal review — read-only once the Night 1 burn
// has completed. Flagged in the PR for Allie's copyedit.
const REVIEW_CONTROL = "Review my wishes";

/**
 * One burn session's ledger: the state snapshot the session opened from,
 * the ordinals it will land (burn-order head first), how many have
 * landed. A ref, not state: a sequence applies burns across renders, and
 * rapid completions (Skip) must never re-read a stale `state` — the
 * draft accumulates each wish's burn locally, and `update` persists it.
 */
interface SessionBurns {
  draft: RitualState;
  ordinals: number[];
  applied: number;
  startBurned: number;
}

/**
 * The whole ritual journey (spec D3), mounted by app/page.tsx — which also
 * decides whether the staging-only burn preview is armed. `previewEnabled`
 * is false everywhere the BURN_PREVIEW env var is absent (production), and
 * false means the ?night clock override is never read (fail closed): the
 * component renders exactly the pre-preview behavior.
 */
export default function RitualApp({
  previewEnabled,
  calendarToken = null,
}: {
  previewEnabled: boolean;
  /** The participant's calendar token (OD-9), minted server-side by
   *  app/page.tsx from the session cookie — the sealed screens' download
   *  links carry it so a cookie-less in-app webview still lands. Null
   *  (tests, the walkthrough) keeps the session-cookie href, whose
   *  failures land on the route's friendly fallback. */
  calendarToken?: string | null;
}) {
  // Server-backed persistence (D3): wishes live behind the authenticated
  // WishStore; a 401 load lands on the welcome/fallback flow.
  const store = useMemo(() => new ApiRitualStore(), []);
  const { state, ready, loadFailed, reload, saveFailed, retryFailed, retrySave, update } =
    useRitualStore(store);
  /** The jar is armed from arrival: the machine OPENS in `pick` (Allie's
   *  corrected order — the participant picks first, then the strike
   *  plays for the wish they chose). */
  const [pickReady, setPickReady] = useState(true);
  /** The participant picked a slip — the index into the waiting pile
   *  (Option B: she chooses WHICH wish burns). Null until she taps. */
  const [pickedSlip, setPickedSlip] = useState<number | null>(null);
  /** True between folding the jar and the first completed burn. */
  const [justSealed, setJustSealed] = useState(false);
  /** The post-burn moment (NIGHTLY.postBurnLine) holds until the
   *  participant taps onward — the ritual's beat of silence deserves
   *  room; it never auto-advances into the next invitation. */
  const [postBurnHold, setPostBurnHold] = useState(false);
  /** Signup sent: the key email is on its way (or staged for preview). */
  const [signup, setSignup] = useState<{ previewLink: string | null } | null>(
    null,
  );
  const [signupError, setSignupError] = useState<string | null>(null);
  /** The time machine's start-fresh in flight (button disabled while the
   *  deletion runs) and its surfaced failure — the machine stays armed. */
  const [freshing, setFreshing] = useState(false);
  const [startFreshError, setStartFreshError] = useState(false);
  /** The burn session's ledger (above) and its generation: a finished
   *  session that leaves fires still owed remounts the overlay — a fresh
   *  pick, a fresh machine — instead of stalling in its terminal phase.
   *  The sequence itself never remounts mid-run. */
  const seqRef = useRef<SessionBurns | null>(null);
  const [session, setSession] = useState(0);
  // The condensed catch-up's frozen session size (declared here with the
  // other hooks; derived at its render site below): the state the session
  // OPENS on, never recomputed as burns land.
  const [sessionSize, setSessionSize] = useState<{
    session: number;
    size: number;
  } | null>(null);
  // The ledger belongs to ONE session: the same tap that opens the fresh
  // overlay (setPreviewNight, onComplete's remount) must clear it, or the
  // next session's first burn reads a stale draft — the ledger looks
  // exhausted, the tap lands nothing, and the second tap she was promised
  // is refused. (The pick tap clears it too; this covers the no-pick
  // Skip path, which never runs onTapWish.)
  const resetSession = (): void => {
    seqRef.current = null;
    setPickedSlip(null);
    setSession((s) => s + 1);
  };
  /** The post-seal review (Allie's Dec 21 rule 1): a sealed jar with zero
   *  burns LANDS on the thirteen-together view — every email link points
   *  here — unless the seal just happened in this session (the windowsill
   *  confirmation keeps its beat) or she dismissed it. `reviewOpen` opens
   *  the same view from the ritual screens; after the Night 1 burn the
   *  view renders read-only (ReviewDesk's editable flag). */
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDismissed, setReviewDismissed] = useState(false);
  /** Staging-only time machine: which night the app believes is "tonight".
   *  A ?night=N URL param wins for the visit; otherwise the persisted
   *  anchor (NightMachine steps write it, so it survives a plain reload
   *  on the same device) applies. Nothing is read without the preview
   *  flag — fail closed, as ever. */
  const [nightOverride, setNightOverride] = useState<number | null>(() => {
    const fromUrl = previewNightOverride(
      previewEnabled,
      typeof window === "undefined" ? null : window.location.search,
    );
    if (fromUrl !== null) return fromUrl;
    return persistedNightAnchor(
      previewEnabled,
      typeof window === "undefined" ? null : window.localStorage,
    );
  });

  if (!ready) return null; // hydration-safe: nothing renders before the store loads

  // All schedule gating is participant-local (spec D5/D6): the ritual
  // runs on the device's own clock — the same IANA zone the participant
  // supplied at signup.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (!state) {
    if (signup) {
      // Review finding 7: this screen is the wait — it gets the same
      // starfield atmosphere as the request screen, a reassurance line,
      // and a way back to a mis-typed address. Deck surface 11 (Dec 20
      // deck sync): the confirmation block is Allie's two lines — her
      // first paragraph as the headline, her second as the body — plus
      // the way back. The forward
      // control is gone: the deck's rule removes 'Get started with your
      // wishes' wherever it cannot click through to the participant's own
      // Writing Desk — before redemption it never can, so the button
      // exists on no live surface. The stuck screen below absorbs load
      // failures once the desk is open. No loop.
      return (
        <main className={welcomeStyles.welcome}>
          <h1 className={welcomeStyles.headline}>
            {MAGIC_LINK.sentConfirmation}
          </h1>
          <p className={welcomeStyles.whatNext}>{MAGIC_LINK.spamNote}</p>
          <p className={welcomeStyles.whatNext}>{MAGIC_LINK.firstStep}</p>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => setSignup(null)}
          >
            {MAGIC_LINK.goBack}
          </button>
        </main>
      );
    }
    if (loadFailed) {
      // Punch list item 3 (Dec 20 debate): a 5xx (or a dead network) is
      // the jar's problem, never a logged-out participant. The signup
      // flow stays buried — re-offering signup here read as her fault
      // and looped testers back through the Door. Retry re-runs the
      // load; it never re-runs signup.
      return (
        <main className={welcomeStyles.welcome}>
          <h1 className={welcomeStyles.headline}>{ERRORS.serverStuck}</h1>
          <button type="button" className="btn-gold" onClick={reload}>
            {ERRORS.retry}
          </button>
        </main>
      );
    }
    return (
      <WelcomeScreen
        // The Door's first-wish line for this visitor's own clock (the
        // evergreen-date fix): the deck's late-joiner swap once night 1
        // has lit, otherwise the computed spark line — tonight, tomorrow,
        // or the spoken Night-1 date, never a stale one.
        firstFireLine={
          litNight(new Date(), timeZone) >= 1
            ? WELCOME.firstFireLineLateJoiner
            : welcomeFirstFireLine(new Date(), timeZone)
        }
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
  // The jar's folded count, everywhere it is told: NIGHT_COUNT minus the
  // burned rows — the keeper's slip stays visible in the pile (it is
  // folded until the reveal, and the deck's own sentence says so: "One of
  // them is the one you keep"). waiting.length (the burnable pile, 12 −
  // burned) is the pick affordance's count, not the jar's.
  const foldedInJar = Math.max(0, NIGHT_COUNT - burned);
  // A burn is on the table: the BurnOverlay is mounted from arrival — the
  // strike is the opening act and plays on its own; the pick waits inside
  // it (Allie's order: spark first, then pick, then burn).
  const burnAvailable =
    (action === "burn" || action === "catch-up") && waiting.length > 0;
  // The star the burn overlay lands in the sky: the LCG generates
  // sequentially, so the last position of a burned+1 run is exactly the
  // star the scene renders after onComplete — no pop on hand-off.
  const nextStar = starPositions(burned + 1, starSeed(skyline.id)).at(-1) ?? null;

  /** Preview-only: shift the app's view of "tonight", mirror it in the URL
   *  so a given night survives a refresh or a shared link, and persist it
   *  as the device's anchor so a plain load (no query params — her phone
   *  bookmark, a PWA re-open) rides the same night. A step also lifts the
   *  post-burn hold and arms a fresh session: the machine moves her to a
   *  new night, and that night's invitation must be ready to tap. */
  const setPreviewNight = (next: number | null): void => {
    setNightOverride(next);
    setPostBurnHold(false);
    resetSession(); // fresh overlay, fresh pick, fresh ledger
    storeNightAnchor(
      previewEnabled,
      typeof window === "undefined" ? null : window.localStorage,
      next,
    );
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (next === null) url.searchParams.delete("night");
    else url.searchParams.set("night", String(next));
    window.history.replaceState(null, "", url);
  };

  /** Staging-only start-fresh (the time machine's reset): delete the
   *  account's ritual state through the existing one-tap deletion, drop
   *  the night anchor, then reload — the next load finds no participant
   *  and opens the Door. No email, no cookie work, no burn-path code. */
  const startFresh = (): void => {
    setFreshing(true);
    void (async () => {
      try {
        const response = await fetch("/api/ritual", { method: "DELETE", cache: "no-store" });
        if (!response.ok && response.status !== 401) {
          throw new Error(`start-fresh deletion failed: ${response.status}`);
        }
        storeNightAnchor(
          previewEnabled,
          typeof window === "undefined" ? null : window.localStorage,
          null,
        );
        if (typeof window !== "undefined") window.location.reload();
      } catch (error: unknown) {
        // Surfaced, not swallowed: the machine reports the failure and
        // stays armed so she can tap again.
        console.error("Start fresh failed", error);
        setFreshing(false);
        setStartFreshError(true);
      }
    })();
  };

  const previewBar = previewEnabled ? (
    <NightMachine
      night={night}
      folded={foldedInJar}
      stars={burned}
      onStep={(delta) => setPreviewNight(stepNight(night, delta))}
      onNow={() => setPreviewNight(null)}
      onStartFresh={startFresh}
      freshing={freshing}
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

  // The post-seal review (Allie's Dec 21 rule 1): a sealed jar with zero
  // burns that is CAUGHT UP — the night-0 wait, nothing burns before the
  // first fire — lands on the thirteen entries together, each editable.
  // That is exactly the pre-8pm state her email links point at. When the
  // ritual is calling (a burn or catch-up on the table), the jar keeps
  // its stage and the review rides the quiet control below — editing
  // stays reachable right up until the first burn lands (rule 2). The
  // server re-checks the window on every save, so a stale view can never
  // write into a closed one; after the Night 1 burn the view renders
  // read-only (ReviewDesk's flag).
  const editWindowOpenNow = editWindowOpen(state);
  const onReview =
    reviewOpen ||
    (editWindowOpenNow && !justSealed && !reviewDismissed && action === "wait");
  if (onReview) {
    return (
      <>
        <ReviewDesk
          wishes={state.wishes.map((w) => w.content)}
          editable={editWindowOpenNow}
          saveFailed={saveFailed}
          calendarToken={calendarToken}
          onSave={(wishes) => {
            update({
              ...state,
              wishes: state.wishes.map((w, i) => ({
                ...w,
                content: wishes[i] ?? w.content,
              })),
            });
            // The jar is the home surface: a landed save returns her to it.
            setReviewOpen(false);
            setReviewDismissed(true);
          }}
          onBack={() => {
            setReviewOpen(false);
            setReviewDismissed(true);
          }}
        />
        {previewBar}
      </>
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
            firstName={state.firstName || null}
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
  // The condensed catch-up (Allie, Dec 20 decision 5): a participant k > 1
  // nights behind plays ONE continuous burn sequence — one pick, then k
  // compressed moments with k landed stars — not k identical full videos.
  // The sequence covers exactly the missed nights (never tonight's own
  // wish: that keeps its full nightly ritual). One missed night behaves
  // exactly like the nightly burn.
  //
  // The size is read ONCE per session — the state the session OPENS on —
  // and never recomputed as burns land: both catchUpCount and the live
  // state shrink with every completed wish, so a live recompute settles a
  // k-night sequence one wish early AND flips the copy mid-sequence (the
  // k=4 live QA: three stars, then the one-missed "tap twice" line with a
  // wish still owed). The overlay's own ledger advances the count; this
  // one stays frozen until the session ends and a fresh one opens.
  // Render-phase state adjustment (the React-documented derived-state
  // pattern): a new session number re-derives the size before commit.
  if (isCatchUp && sessionSize?.session !== session) {
    setSessionSize({ session, size: catchUpSessionSize(state, night) });
  }
  const sequenceCount =
    isCatchUp && sessionSize?.session === session ? sessionSize.size : 1;
  /** Land one wish's burn per call — the overlay fires it after each
   *  moment, including the last. The ledger opens on the first call so
   *  the snapshot is the session's opening state; the draft accumulates
   *  so a rapid burst (Skip landing k wishes in one tick) never re-reads
   *  a stale state or burns an ordinal twice. */
  const applySequenceBurn = (): void => {
    if (!seqRef.current) {
      // Option B: the picked slip's ordinal leads the ledger — the wish
      // she tapped is the one that burns first. No pick (a skip) keeps
      // pile order, head first, the same wish the fixed order burned.
      const ordinals = waiting.map((w) => w.ordinal);
      const picked = pickedSlip !== null ? ordinals[pickedSlip] : undefined;
      seqRef.current = {
        draft: state,
        ordinals:
          picked !== undefined
            ? [picked, ...ordinals.filter((o) => o !== picked)]
            : ordinals,
        applied: 0,
        startBurned: state.burnedOrdinals.length,
      };
    }
    const seq = seqRef.current;
    const ordinal = seq.ordinals[seq.applied];
    if (ordinal === undefined) return; // ledger exhausted; nothing to land
    seq.applied += 1;
    seq.draft = applyBurn(seq.draft, ordinal);
    update(seq.draft);
  };
  // Headline priority: the just-sealed confirmation, then the catch-up
  // seed line, then the nightly invitation. The post-burn hold renders
  // NO headline at all — her tab-6 screen is imagery only, with the
  // next-night line fading in once the star settles.
  // The late-joiner sealed line keys on MISSED fires (nights that closed
  // without their fire), not on the night number alone — at night 1 with
  // zero fires passed, nothing has been missed and the standard line is
  // the honest one.
  const headline = justSealed
    ? catchUpCount(state, night) > 0
      ? WRITING.sealedConfirmationLateJoiner
      : WRITING.sealedConfirmation
    : isCatchUp
      ? sequenceCount > 1
        ? CATCH_UP.severalMissedHeadline
        : CATCH_UP.oneMissed
      : action === "burn"
        ? NIGHTLY.preBurnInvitation
        : null;
  // Her tab-6 rule: the nightly opener leads with the tap instruction
  // alone — the folded count leaves the pre-burn screen (it stays on the
  // catch-up and just-sealed screens, which quote it untouched).
  const showRemaining = !postBurnHold && !(action === "burn" && !justSealed);

  return (
    <div className={previewEnabled ? "preview-pad" : undefined}>
      <WindowsillScene
        burnedCount={burned}
        foldedCount={foldedInJar}
        skyline={skyline}
        settling={justSealed}
        // Allie's reorder: no steady flame until the strike has earned one
        // — the candle lights when the burn completes (the post-burn hold).
        candleUnlit={burnAvailable && !postBurnHold}
        canTapWish={
          burnAvailable && pickReady && !postBurnHold
        }
        onTapWish={(slipIndex) => {
          // Option B: the tapped slip IS the wish that burns. A fresh
          // pick also opens a fresh session ledger. The index maps into
          // the waiting pile; the guard keeps a stale tap (the pile
          // changed mid-render) from burning a wish that is not there.
          const wish = waiting[slipIndex];
          if (!wish) return;
          seqRef.current = null;
          setPickedSlip(slipIndex);
        }}
        burnSlot={
          burnAvailable && !postBurnHold ? (
            <BurnOverlay
              key={session}
              nextStar={nextStar}
              picked={pickedSlip !== null}
              onPicking={() => setPickReady(true)}
              sequenceCount={sequenceCount}
              onWishComplete={applySequenceBurn}
              onComplete={() => {
                // Every burn this session owed already landed via
                // onWishComplete — one star per wish, in order, the
                // picked slip first (Option B). onComplete only closes
                // the session.
                setPickReady(false);
                setPickedSlip(null);
                setJustSealed(false);
                // The post-burn hold is for the night's LAST fire: read
                // the ledger, not the render's `burned` (a Skip settles
                // the session in the same tick its burns land — the
                // render's count is stale). A finished catch-up still owes
                // tonight's own wish: no hold — the session remounts and
                // the nightly invitation returns at once.
                const seq = seqRef.current;
                const endBurned = seq ? seq.startBurned + seq.applied : burned + 1;
                if (endBurned < night) {
                  resetSession(); // fresh overlay, fresh pick, fresh ledger
                  return;
                }
                setPostBurnHold(true);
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
          sequenceCount > 1 ? (
            <p className="remaining">{severalMissedLine(sequenceCount)}</p>
          ) : (
            <p className="remaining">{CATCH_UP.oneMissedFollowUp}</p>
          )
        ) : null}
        {postBurnHold ? (
          // Her tab-6 pattern, the one "what comes next" line: fades in
          // below the settled imagery — no other copy, no onward control.
          <p className="next-night">{nextNightEmailLine(night + 1)}</p>
        ) : null}
        {showRemaining ? (
          <p className="remaining">
            {remainingLine(foldedInJar)}
          </p>
        ) : null}
        {state.sealedAt !== null && !postBurnHold ? (
          // The post-seal review's entry from the jar screens: every quiet
          // moment through the edit window — including while tonight's
          // burn waits (the burn overlay sits in the slot above), never
          // over the post-burn hold (that beat stays imagery and one
          // line, her tab-6 rule). Before the Night 1 burn the view opens
          // editable; after it, read-only.
          <>
            <button
              type="button"
              className="btn-quiet"
              onClick={() => setReviewOpen(true)}
            >
              {REVIEW_CONTROL}
            </button>
            {/* The optional calendar add (Allie's approved upgrade): two
                quiet download links beside the review control — same
                quiet-control pattern, never automatic, no state change.
                It rides the same hold rule: the post-burn beat above
                keeps its silence. */}
            <CalendarAdd token={calendarToken ?? ""} />
            {/* The send-to-a-friend invite (work order OD-8): the same
                quiet-control pattern, closed until tapped — a form behind
                its button, never an automatic send. Rides the same hold
                rule as the other sealed-screen controls. */}
            <FriendInvite />
          </>
        ) : null}
      </WindowsillScene>
      {saveFailed ? (
        // The save-failure notice, rewritten Dec 22 after Allie's verdict
        // on the smoke paragraph ("that error message is terrible"): one
        // plain line, no lore. The store retries the save on its own and
        // clears this on success; a retry that still fails earns the
        // Retry control — the participant decides, with a reconnect
        // still retrying on its own.
        <>
          <p className={welcomeStyles.error} role="alert">
            {ERRORS.saveRetry}
          </p>
          {retryFailed ? (
            <button
              type="button"
              className="btn-quiet"
              onClick={retrySave}
            >
              {ERRORS.retry}
            </button>
          ) : null}
        </>
      ) : null}
      {startFreshError ? (
        // The time machine's failure line: the deletion didn't land, so
        // the account is untouched and the tap can simply repeat.
        <p className={welcomeStyles.error} role="alert">
          The time machine couldn’t clear the account — check the connection
          and tap Start fresh again.
        </p>
      ) : null}
      {previewBar}
    </div>
  );
}
