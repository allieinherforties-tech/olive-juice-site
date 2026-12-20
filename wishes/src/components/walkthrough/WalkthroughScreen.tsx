"use client";

import { useState } from "react";
import BurnOverlay from "@/components/BurnOverlay";
import FallbackScreen from "@/components/FallbackScreen";
import RevealScreen from "@/components/RevealScreen";
import WelcomeScreen from "@/components/WelcomeScreen";
import WindowsillScene from "@/components/WindowsillScene";
import WritingDesk from "@/components/WritingDesk";
import { CATCH_UP, MAGIC_LINK, NIGHTLY, nextNightEmailLine, remainingLine, WRITING } from "@/lib/copy";
import welcomeStyles from "@/components/WelcomeScreen.module.css";
import { BURN_NIGHTS } from "@/lib/ritual";
import { NIGHT_COUNT } from "@/lib/nights";
import { resolveSkyline, starPositions, starSeed } from "@/lib/skyline";
import {
  PREVIEW_PARTICIPANT,
  SAMPLE_WISHES,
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
}: BurnStageProps & { autoPick?: boolean }) {
  /** The jar is armed from arrival (the machine opens in `pick`). */
  const [pickReady, setPickReady] = useState(true);
  /** The participant picked a wish (or the stage auto-picks to pin the
   *  strike for review). */
  const [picked, setPicked] = useState(autoPick);
  const [lastBurned, setLastBurned] = useState<number | null>(null);
  // The post-burn moment holds until Continue — parity with RitualApp's
  // live hold (review finding 4): the walkthrough taught the wrong rhythm
  // by snapping back to the pre-burn state the instant the star landed.
  const [postBurnHold, setPostBurnHold] = useState(false);
  const [cityKey, setCityKey] = useState<string | null>(null);
  const skyline = resolveSkyline(cityKey);

  const shownBurned = lastBurned ?? burnedCount;
  const shownFolded = lastBurned === null ? foldedCount : foldedCount - 1;
  const nextStar =
    starPositions(shownBurned + 1, starSeed(skyline.id)).at(-1) ?? null;

  return (
    <WindowsillScene
      burnedCount={shownBurned}
      foldedCount={shownFolded}
      skyline={skyline}
      candleUnlit={!postBurnHold}
      canTapWish={pickReady && !postBurnHold}
      onTapWish={() => setPicked(true)}
      burnSlot={
        !postBurnHold ? (
          <BurnOverlay
            nextStar={nextStar}
            picked={picked}
            onPicking={() => setPickReady(true)}
            onComplete={() => {
              setLastBurned(burnedCount + 1);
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

/** Sent-confirmation state, mirroring RitualApp's post-signup screen:
 *  the same starfield and her tab-2 fix — the forward control says
 *  'Get started with your wishes' and clicks through to the Writing Desk. */
function MagicLinkSent() {
  const [started, setStarted] = useState(false);
  if (started) {
    // The click-through her fallback requires: a real desk, sample-wish
    // free, no store behind it (the walkthrough's no-op save).
    return <WritingDesk initial={[]} onSave={noop} />;
  }
  return (
    <main className={welcomeStyles.welcome}>
      <h1 className={welcomeStyles.headline}>{MAGIC_LINK.sentConfirmation}</h1>
      <p className={welcomeStyles.whatNext}>{MAGIC_LINK.checkYourEmail}</p>
      <button type="button" className="btn-quiet">
        {MAGIC_LINK.goBack}
      </button>
      <button
        type="button"
        className="btn-gold"
        onClick={() => setStarted(true)}
      >
        {MAGIC_LINK.sentButton}
      </button>
    </main>
  );
}

export default function WalkthroughScreen({ stage }: { stage: RenderableStage }) {
  switch (stage.id) {
    case "welcome-first-impression":
      // Pinned pre-fade: the sky stands alone on purpose, no timer.
      return (
        <WelcomeScreen
          lateJoiner={false}
          error={null}
          onSubmit={noop}
          initialDoorView={{ kind: "first-impression" }}
        />
      );
    case "welcome":
      // Pinned past the fade: the invitation, with Begin revealing the form.
      return (
        <WelcomeScreen
          lateJoiner={false}
          error={null}
          onSubmit={noop}
          initialDoorView={{ kind: "invitation" }}
        />
      );
    case "story-overlay":
      return (
        <WelcomeScreen
          lateJoiner={false}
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
    case "nightly-burn":
      return (
        <BurnStage
          burnedCount={0}
          foldedCount={12}
          headline={NIGHTLY.preBurnInvitation}
        />
      );
    case "strike-opener":
      // The strike pinned for review: the stage auto-picks on mount, so
      // the fluid strike plays on arrival and flows into the burn.
      return (
        <BurnStage
          burnedCount={0}
          foldedCount={12}
          headline={NIGHTLY.preBurnInvitation}
          autoPick
        />
      );
    case "post-burn":
      return <PostBurnStage />;
    case "post-burn-final-night":
      return <PostBurnStage finalNight />;
    case "night-sky-2":
      return <NightSkyStage stars={2} />;
    case "night-sky-3":
      return <NightSkyStage stars={3} />;
    case "catch-up-one":
      return (
        <BurnStage
          burnedCount={2}
          foldedCount={10}
          headline={CATCH_UP.oneMissed}
          followUp={CATCH_UP.oneMissedFollowUp}
        />
      );
    case "catch-up-several":
      return (
        <BurnStage
          burnedCount={2}
          foldedCount={10}
          headline={CATCH_UP.severalMissedHeadline}
          followUp={CATCH_UP.severalMissed}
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

/** One star up, the post-burn moment held on screen — mirrors RitualApp's
 *  post-burn hold. Her tab-6 pass strips every line: imagery only (the
 *  star count matches the night), the next-night line fading in below.
 *  The final-night variant reads Night 13 — the reveal email. */
function PostBurnStage({ finalNight = false }: { finalNight?: boolean }) {
  const [cityKey, setCityKey] = useState<string | null>(null);
  return (
    <WindowsillScene
      burnedCount={finalNight ? BURN_NIGHTS : 1}
      foldedCount={finalNight ? 1 : 11}
      skyline={resolveSkyline(cityKey)}
      onCityPick={setCityKey}
    >
      <p className="next-night">
        {nextNightEmailLine(finalNight ? NIGHT_COUNT : 2)}
      </p>
    </WindowsillScene>
  );
}

/** The accumulated sky after N burns (Allie's night 1 / 2 / 3 evidence
 *  pins): the same scene, the same deterministic placement the app draws
 *  on that night — the new star in its new place, the earlier ones
 *  unmoved. The candle stays lit from the previous night's fire. */
function NightSkyStage({ stars }: { stars: number }) {
  const [cityKey, setCityKey] = useState<string | null>(null);
  return (
    <WindowsillScene
      burnedCount={stars}
      foldedCount={BURN_NIGHTS - stars}
      skyline={resolveSkyline(cityKey)}
      onCityPick={setCityKey}
    >
      <p className="next-night">{nextNightEmailLine(stars + 1)}</p>
    </WindowsillScene>
  );
}
