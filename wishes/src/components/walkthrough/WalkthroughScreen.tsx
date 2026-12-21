"use client";

import { useState } from "react";
import BurnOverlay from "@/components/BurnOverlay";
import FallbackScreen from "@/components/FallbackScreen";
import RevealScreen from "@/components/RevealScreen";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import { CATCH_UP, MAGIC_LINK, NIGHTLY, WELCOME, nextNightEmailLine, remainingLine, severalMissedLine, welcomeFirstFireLine, WRITING } from "@/lib/copy";
import welcomeStyles from "@/components/WelcomeScreen.module.css";
import { litNight } from "@/lib/nights";
import { useClientNow } from "@/lib/useClientNow";
import { BURN_NIGHTS } from "@/lib/ritual";
import { resolveSkyline, starPositions, starSeed } from "@/lib/skyline";
import {
  PREVIEW_PARTICIPANT,
  SAMPLE_WISHES,
  afterBurnSceneState,
  openerSceneState,
  type RenderableStage,
} from "@/lib/walkthrough";

/**
 * Renders one walkthrough stage: the real screen component, dressed for a
 * synthetic moment of the ritual (PREVIEW_PARTICIPANT + SAMPLE_WISHES in
 * lib/walkthrough.ts). Every handler is a no-op and no store is mounted —
 * the same isolation as the burn preview, so a jump cannot create a row
 * the real ritual clock, emails, or burn gating can see.
 */

/** No-op handlers keep interactive previews harmless: local edits only. */
const noop = (): void => undefined;

interface BurnStageProps {
  burnedCount: number;
  foldedCount: number;
  headline: string;
  followUp?: string;
}

/**
 * The windowsill with its tap-to-pick jar, wired exactly like RitualApp:
 * the BurnOverlay mounts from arrival with the jar ARMED (Allie's
 * corrected order — the participant picks first), the machine holds in
 * `pick` until the tap, then the strike plays for the chosen wish and
 * flows pick → strike → folded → burning → smoke → star — one continuous
 * gesture. The replayable lastBurned bump settles the finished star into
 * the sky, so the jump can replay.
 */
function BurnStage({
  burnedCount,
  foldedCount,
  headline,
  followUp,
  /** Pin the strike for review: auto-pick on mount so the strike plays
   *  on arrival (the strike-opener stage). */
  autoPick = false,
  /** Wishes this stage's session covers: > 1 pins the condensed
   *  catch-up — one continuous fire, k compressed moments, k stars
   *  landing one per wish (RitualApp's live behavior, walkthrough side). */
  sequenceCount = 1,
}: BurnStageProps & { autoPick?: boolean; sequenceCount?: number }) {
  /** The jar is armed from arrival (the machine opens in `pick`). */
  const [pickReady, setPickReady] = useState(true);
  /** The participant picked a wish (or the stage auto-picks to pin the
   *  strike for review). */
  const [picked, setPicked] = useState(autoPick);
  /** Wishes whose moments have landed — one star each, in order. */
  const [applied, setApplied] = useState(0);
  // The post-burn moment holds until Continue — parity with RitualApp's
  // live hold (review finding 4): the walkthrough taught the wrong rhythm
  // by snapping back to the pre-burn state the instant the star landed.
  const [postBurnHold, setPostBurnHold] = useState(false);
  const [cityKey, setCityKey] = useState<string | null>(null);
  const skyline = resolveSkyline(cityKey);

  const shownBurned = burnedCount + applied;
  const shownFolded = foldedCount - applied;
  const nextStar =
    starPositions(shownBurned + 1, starSeed(skyline.id)).at(-1) ?? null;

  return (
    <WindowsillScene
      burnedCount={shownBurned}
      foldedCount={shownFolded}
      skyline={skyline}
      candleUnlit={!postBurnHold}
      canTapWish={pickReady && !postBurnHold}
      onTapWish={(slipIndex) => {
        // Option B parity with RitualApp: the tapped slip is the pick.
        // The walkthrough burns no real wish, so the index only drives
        // the gesture — the stage's own counts settle the scene after.
        void slipIndex;
        setPicked(true);
      }}
      burnSlot={
        !postBurnHold ? (
          <BurnOverlay
            nextStar={nextStar}
            picked={picked}
            onPicking={() => setPickReady(true)}
            sequenceCount={sequenceCount}
            onWishComplete={() => setApplied((a) => a + 1)}
            onComplete={() => {
              setPickReady(false);
              setPicked(false);
              setPostBurnHold(true);
            }}
          />
        ) : undefined
      }
      onCityPick={setCityKey}
    >
      {!postBurnHold && headline ? (
        <p className="invitation">{headline}</p>
      ) : null}
      {followUp && !postBurnHold ? (
        <p className="remaining">{followUp}</p>
      ) : null}
      {postBurnHold ? (
        // Her tab-6 post-ritual screen: imagery only, the next-night line
        // fades in below once the star settles. No other copy, no onward
        // control — the walkthrough pin replays on reload. The replayed
        // burn is night burnedCount + 1, so the next email is night + 2.
        <p className="next-night">{nextNightEmailLine(burnedCount + 2)}</p>
      ) : null}
      {/* The folded count stays on the catch-up screens (deck row 'Remaining
          count'); her tab-6 pass removes it from the nightly opener. */}
      {followUp ? (
        <p className="remaining">{remainingLine(Math.max(0, BURN_NIGHTS - shownBurned))}</p>
      ) : null}
    </WindowsillScene>
  );
}

/**
 * Sent-confirmation state, mirroring RitualApp's post-signup screen: the
 * same starfield and deck surface 11's three-line block. The forward
 * control is gone — the deck's rule removes 'Get started with your
 * wishes' wherever it cannot click through to the participant's own
 * Writing Desk, and no walkthrough pin can. Her fallback keeps the
 * screen an honest wait.
 */
function MagicLinkSent() {
  return (
    <main className={welcomeStyles.welcome}>
      <h1 className={welcomeStyles.headline}>{MAGIC_LINK.sentConfirmation}</h1>
      <p className={welcomeStyles.whatNext}>{MAGIC_LINK.spamNote}</p>
      <p className={welcomeStyles.whatNext}>{MAGIC_LINK.firstStep}</p>
      <button type="button" className="btn-quiet">
        {MAGIC_LINK.goBack}
      </button>
    </main>
  );
}

export default function WalkthroughScreen({
  stage,
  night = null,
  sequenceCount = null,
}: {
  stage: RenderableStage;
  /** The ?night=N override (0–13), or null for the pin's default night. */
  night?: number | null;
  /** The catch-up pins' ?nights=K override (1–11): how many missed
   *  wishes the condensed sequence walks. Null keeps the pin's default. */
  sequenceCount?: number | null;
}) {
  // The Door pins show the visitor-true first-fire line (the
  // evergreen-date fix) — the same expression RitualApp computes, but
  // useClientNow is null until mounted: this route SSRs (force-dynamic),
  // so the server's UTC zone must never bake a phrase into the HTML.
  // Until the client clock arrives, the deck's December sentence stands
  // (a sub-second beat on a staging-only page), then the visitor's own.
  const now = useClientNow();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const doorFirstFireLine =
    now === null
      ? WELCOME.firstFireLine
      : litNight(now, timeZone) >= 1
        ? WELCOME.firstFireLineLateJoiner
        : welcomeFirstFireLine(now, timeZone);
  switch (stage.id) {
    case "welcome-first-impression":
      // Pinned pre-fade: the sky stands alone on purpose, no timer.
      return (
        <WelcomeScreen
          firstFireLine={doorFirstFireLine}
          error={null}
          onSubmit={noop}
          initialDoorView={{ kind: "first-impression" }}
        />
      );
    case "welcome":
      // Pinned past the fade: the combined page — the invitation with the
      // inline signup form (no Begin step; Allie, Dec 20).
      return (
        <WelcomeScreen
          firstFireLine={doorFirstFireLine}
          error={null}
          onSubmit={noop}
          initialDoorView={{ kind: "invitation" }}
        />
      );
    case "story-overlay":
      return (
        <WelcomeScreen
          firstFireLine={doorFirstFireLine}
          error={null}
          onSubmit={noop}
          initialDoorView={{ kind: "story-overlay" }}
        />
      );
    case "writing-empty":
      // Default pin: the stepper's first slip, blank.
      return <WritingDesk initial={[]} onSave={noop} />;
    case "writing-prefilled":
      return <WritingDesk initial={[...SAMPLE_WISHES]} onSave={noop} />;
    case "writing-mid-stepper":
      // Pinned to slip 7: the first six written, the rest still blank.
      return (
        <WritingDesk
          initial={SAMPLE_WISHES.map((wish, i) => (i < 6 ? wish : ""))}
          onSave={noop}
          initialView={{ kind: "stepper", slipIndex: 6 }}
        />
      );
    case "writing-list":
      // Pinned to the show-all list the stepper's toggle opens.
      return (
        <WritingDesk
          initial={[...SAMPLE_WISHES]}
          onSave={noop}
          initialView={{ kind: "list" }}
        />
      );
    case "sealed":
      return <SealedStage />;
    case "nightly-burn": {
      // Parameterized by night: the opener for night N has N−1 fires
      // already up (default night 1, the original pin).
      const opener = openerSceneState(night ?? 1);
      return (
        <BurnStage
          burnedCount={opener.burnedCount}
          foldedCount={opener.foldedCount}
          headline={NIGHTLY.preBurnInvitation}
        />
      );
    }
    case "strike-opener": {
      // The strike pinned for review: the stage auto-picks on mount, so
      // the fluid strike plays on arrival and flows into the burn.
      const opener = openerSceneState(night ?? 1);
      return (
        <BurnStage
          burnedCount={opener.burnedCount}
          foldedCount={opener.foldedCount}
          headline={NIGHTLY.preBurnInvitation}
          autoPick
        />
      );
    }
    case "post-burn":
      return <SkyStage night={night ?? 1} />;
    case "post-burn-final-night":
      return <SkyStage night={night ?? 12} />;
    case "night-sky-2":
      return <SkyStage night={night ?? 2} />;
    case "night-sky-3":
      return <SkyStage night={night ?? 3} />;
    case "catch-up-one":
      return (
        <BurnStage
          burnedCount={2}
          // Live jar rule (folded = 13 − burned); the old pin drifted one low.
          foldedCount={11}
          headline={CATCH_UP.oneMissed}
          followUp={CATCH_UP.oneMissedFollowUp}
        />
      );
    case "catch-up-several":
      // The condensed sequence pin (Allie, Dec 20): "a few nights" walks
      // one continuous burn — one pick, k compressed moments, k stars
      // landing one per wish, exactly the live app's mechanic. ?nights=K
      // re-dresses the pin for any k a tester needs to see. The follow-up
      // names the real count for k > 2 — the same line the live app
      // renders (severalMissedLine), so the pin never teaches a promise
      // the ritual doesn't keep.
      return (
        <BurnStage
          burnedCount={2}
          foldedCount={11}
          headline={CATCH_UP.severalMissedHeadline}
          followUp={severalMissedLine(sequenceCount ?? 3)}
          sequenceCount={sequenceCount ?? 3}
        />
      );
    case "magic-link-request":
      return <FallbackScreen staleKey={false} />;
    case "magic-link-sent":
      return <MagicLinkSent />;
    case "magic-link-expired":
      return <FallbackScreen staleKey />;
    case "reveal-keepsake":
      return (
        <RevealScreen
          wish={SAMPLE_WISHES[12]}
          burnedCount={12}
          firstName={PREVIEW_PARTICIPANT.firstName}
          onEmailCopy={noop}
        />
      );
    default: {
      // Unavailable stages never reach here: the [stage] page 404s them
      // before mounting. Exhaustiveness guard for future registry rows.
      const exhaustive: never = stage.id;
      throw new Error(`Walkthrough stage not wired: ${exhaustive as string}`);
    }
  }
}

/**
 * The just-sealed jar (PR #48's fold-and-settle moment): thirteen slips
 * settling in the jar under the sealed confirmation, view picker on.
 */
function SealedStage() {
  const [cityKey, setCityKey] = useState<string | null>(null);
  return (
    <WindowsillScene
      burnedCount={0}
      foldedCount={13}
      skyline={resolveSkyline(cityKey)}
      settling
      onCityPick={setCityKey}
    >
      <p className="invitation">{WRITING.sealedConfirmation}</p>
    </WindowsillScene>
  );
}

/**
 * The sky after night N's burn (the parameterized post-burn / night-sky
 * / final-night pins, one renderer): N stars in their deterministic
 * places, the earlier ones unmoved, the candle lit from the fire, and
 * the one "what comes next" line — the next-night email for N+1. The
 * jar follows the live app's rule (folded = 13 − burned), so night 12
 * leaves the keeper's single slip. No other copy (her tab-6 pass).
 */
function SkyStage({ night }: { night: number }) {
  const scene = afterBurnSceneState(night);
  const [cityKey, setCityKey] = useState<string | null>(null);
  return (
    <WindowsillScene
      burnedCount={scene.burnedCount}
      foldedCount={scene.foldedCount}
      skyline={resolveSkyline(cityKey)}
      onCityPick={setCityKey}
    >
      <p className="next-night">{nextNightEmailLine(scene.nextNight)}</p>
    </WindowsillScene>
  );
}
