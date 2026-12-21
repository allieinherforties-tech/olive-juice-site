import type { Skyline } from "@/lib/skyline";
import { protoStarPositions, starPositions, starSeed } from "@/lib/skyline";
import { LANDMARK_VIEWBOX } from "@/lib/skylines";
import RitualFlame from "./RitualFlame";
import SkylinePicker from "./SkylinePicker";
import styles from "./WindowsillScene.module.css";

// Not a Copy Deck row — the deck's burn button ("Set it alight") predates
// tap-to-burn: the folded wish itself is now the trigger, and this is the
// stem of its accessible name (flagged in the PR for Allie's copyedit).
// Option B (Allie, Dec 20) makes every slip a tappable choice, and the
// choice is deliberately blind (wish content stays unread until night
// 13) — no label can distinguish content. PR #74's flagged follow-up:
// twelve same-named buttons were homogeneous for assistive tech, so each
// slip's name ends with its position in the pile ("…, slip 3 of 12") —
// a screen-reader user can aim at a slip the way a sighted user taps
// one, and the blind-choice honesty is untouched.
export const TAP_BURN_LABEL = "Burn tonight's wish";

/** The slip button's accessible name: the shared label plus the slip's
 *  position in the waiting pile — "Burn tonight's wish, slip 3 of 12".
 *  Positional, never content-based: the choice stays blind. */
export function slipTapLabel(index: number, count: number): string {
  return `${TAP_BURN_LABEL}, slip ${index + 1} of ${count}`;
}

/** Warm paper tones for the folded slips, inside the --paper family
 *  (review finding 2): pure white was the hardest edge in the scene. */
const SLIP_TONES = ["#f5f2ec", "#efe9dd", "#e9e1d3", "#f2ede4"] as const;

/**
 * Deterministic per-slip variation — the tumbled look of the approved
 * mock (art_3lO8fouR, Allie rework round 3: "the wishes are mixed up and
 * naturally in there"): a wide tilt in ±24°, a sink in ±10px, a size in
 * 0.8–1.15×, and one of four warm paper tones. Index-derived — never
 * Math.random — so server and client render the same slips and hydration
 * never drifts.
 */
export function slipVariation(i: number): {
  tilt: number;
  sink: number;
  scale: number;
  tone: string;
} {
  return {
    tilt: ((i * 47) % 49) - 24, // coprime with 49: cycles −24..+24
    sink: ((i * 31) % 21) - 10, // coprime with 21: cycles −10..+10
    // Two-decimal rounding keeps the scale honest (0.8 + 7*0.05 is
    // 1.1500000000000001 in IEEE floats — the style attribute must not
    // carry that tail).
    scale: Math.round((0.8 + ((i * 17) % 8) * 0.05) * 100) / 100, // 0.8×..1.15×
    tone: SLIP_TONES[i % SLIP_TONES.length],
  };
}

/** The pile's fixed slot plan: rows across the jar's floor, bottom to
 *  top — five resting on the glass, then four, then three, and the
 *  thirteenth crowned on top. Slips render in slot order, so the pile
 *  always grows from the floor up and shrinks from the crown down
 *  (foldedCount = NIGHT_COUNT − burned: a burn takes the top slip).
 *  Allie's Dec 20 walkthrough note: the old flex-wrap layout read as two
 *  arranged columns; the pile must read as dropped-in, hand-settled. */
const PILE_ROWS = [5, 4, 3, 1] as const;

/** Slot geometry inside the 184×300px jar (px): the pile spans the floor
 *  between the glass curves (28..146 leaves room for the widest scaled
 *  slip's tilt), rows rise 12px — past the 24px slip height, so each row
 *  rests on the one below — and the floor row sits on the glass's bottom
 *  curve. */
const PILE_LEFT = 28;
const PILE_SPAN = 118;
const PILE_ROW_BASE = 14;
const PILE_ROW_STEP = 12;

/** The Lehmer seed for the pile's jitter — a fixed constant, not the city
 *  key: the same pile everywhere, unlike the sky (the jar's contents don't
 *  depend on the view). */
const PILE_SEED = 20261221;

/**
 * Deterministic pile slot for slip i — where in the jar the slip settles
 * (left edge of its 34×24px box, bottom above the jar floor, stacking
 * order). Same Lehmer discipline as the star field (lib/skyline.ts): no
 * Math.random — server and client render the same pile, hydration never
 * drifts — and slot i is a pure function of i, so burning the top slip
 * never moves the rest: each slip's home is independent of how many slips
 * came after it. The jitter (±5px horizontal, 0–5px rise within a row) is
 * the hand-settled irregularity; rows offset half a cell so courses bond
 * like bricks instead of stacking into columns.
 */
export function slipPileSlot(i: number): {
  left: number;
  bottom: number;
  z: number;
} {
  let row = 0;
  let rowStart = 0;
  while (row < PILE_ROWS.length - 1 && rowStart + PILE_ROWS[row] <= i) {
    rowStart += PILE_ROWS[row];
    row += 1;
  }
  const col = i - rowStart;
  const inRow = PILE_ROWS[row];
  // Advance the Lehmer stream to this slot's pair of draws — slot i's
  // jitter never depends on the rendered count.
  let s = PILE_SEED % 2147483647;
  for (let d = 0; d < 2 * i; d++) s = (s * 16807) % 2147483647;
  const jx = ((s = (s * 16807) % 2147483647) / 2147483647) * 10 - 5;
  const jy = ((s = (s * 16807) % 2147483647) / 2147483647) * 5;
  const cell = PILE_SPAN / inRow;
  const centerX =
    PILE_LEFT + cell * (col + 0.5) + (row % 2 === 1 ? cell / 2 : 0) + jx;
  return {
    left: Math.round(centerX - 17), // anchor the slip's 34px box
    bottom: PILE_ROW_BASE + row * PILE_ROW_STEP + Math.round(jy),
    z: i + 1, // floor slips underneath, the crown on top
  };
}

interface WindowsillSceneProps {
  burnedCount: number;
  foldedCount: number;
  /** The 13th slip glows instead of burning on reveal night. */
  revealGlow?: boolean;
  skyline: Skyline;
  /** Presence of the handler renders the surface-13 correction control. */
  onCityPick?: (cityKey: string) => void;
  /** Just sealed: the thirteen slips fold-and-settle into the jar
   *  (art_IDzTG1EM). Rendering-only — the save has already landed. */
  settling?: boolean;
  /** While a slip burns, the BurnOverlay's candle stands in and this
   *  scene candle's flame dims to an ember — one fire on screen at a
   *  time (review finding 1). Restored when the overlay leaves. */
  candleDormant?: boolean;
  /** The nightly opener re-ordered the fire's birth (Allie, Dec 19: the
   *  spark is the point — the lit candle read confusing): while the burn
   *  is pending, the candle stands unlit — no steady flame until the
   *  strike has earned one. It lights when the burn completes. */
  candleUnlit?: boolean;
  /** Tap-to-pick (Allie's Option B, Dec 20): when a burn is the next
   *  action, every folded slip in the jar is individually tappable — the
   *  participant chooses WHICH wish burns tonight. The choice is blind by
   *  design: picking a slip never reveals what it says (unread until
   *  night 13). */
  canTapWish?: boolean;
  /** Presence of the handler arms the tap affordance. The argument is the
   *  tapped slip's index in the rendered pile (waiting order) — RitualApp
   *  maps it to the wish ordinal that will burn. */
  onTapWish?: (slipIndex: number) => void;
  /** When burning, RitualApp passes the BurnOverlay through; it is
   *  anchored inside the jar row so the burn happens in the room. */
  burnSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * The one page that is the ritual: a jar on a windowsill, the night sky
 * through the window. Every visit shows exactly one next action (children).
 */
export default function WindowsillScene({
  burnedCount,
  foldedCount,
  revealGlow = false,
  skyline,
  onCityPick,
  settling = false,
  candleDormant = false,
  candleUnlit = false,
  canTapWish = false,
  onTapWish,
  burnSlot,
  children,
}: WindowsillSceneProps) {
  return (
    <div className={styles.scene} data-burn-scene="">
      <div
        className={styles.window}
        role="img"
        // Dec 20 sweep (Mae P1): pluralize — "1 star", "3 stars" — this
        // label is the screen reader's nightly read of the sky.
        aria-label={`Night sky through the window with ${burnedCount} ${burnedCount === 1 ? "star" : "stars"}, view of ${skyline.label}`}
      >
        <div className={styles.sky}>
          {/* The rest-state sky (Allie, Dec 20: "there should be dots in
              the sky but not fully-formed stars. it should be clear that
              it's a sky"): a faint proto-star dot field is the sky's
              backdrop, present from the first seal onward. Formed stars
              layer on top — they belong only to nights actually lived. */}
          <div className={styles.protoStars} aria-hidden="true">
            {protoStarPositions(starSeed(skyline.id)).map((pos, i) => (
              <span
                key={i}
                className={styles.protoStar}
                style={
                  {
                    left: pos.left,
                    top: pos.top,
                    width: `${pos.size}px`,
                    height: `${pos.size}px`,
                    "--proto-o": pos.opacity.toFixed(2),
                    // Stagger the twinkle so the field shimmers, not blinks.
                    animationDelay: `${((i % 9) * 0.7).toFixed(2)}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          {starPositions(burnedCount, starSeed(skyline.id)).map((pos, i) => (
            <span
              key={i}
              className={styles.star}
              style={{ left: pos.left, top: pos.top }}
              aria-hidden="true"
            >
              ✦
            </span>
          ))}
        </div>
        {/* OD-3: the landmark layer — hand-authored SVG silhouettes for
            the eleven views (spires, domes, bridge cables) the bars can't
            draw. Decorative like the bars; the window's aria-label carries
            the meaning. Bars remain the fallback for cities without a
            landmark file. */}
        {skyline.landmarks ? (
          <svg
            className={styles.landmarks}
            viewBox={`0 0 ${LANDMARK_VIEWBOX.width} ${LANDMARK_VIEWBOX.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {skyline.landmarks.paths.map((path, i) =>
              path.stroke ? (
                <path
                  key={i}
                  d={path.d}
                  fill="none"
                  stroke="var(--sky-deep)"
                  strokeWidth="1.5"
                />
              ) : (
                <path key={i} d={path.d} fill={path.fill ?? "var(--sky-deep)"} />
              ),
            )}
          </svg>
        ) : skyline.silhouette.length > 0 ? (
          <div className={styles.skyline} aria-hidden="true">
            {skyline.silhouette.map((height, i) => (
              <span
                key={i}
                className={styles.building}
                style={{ height: `${(height * 100).toFixed(1)}%` }}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div className={styles.sill} />
      <div className={styles.jarRow}>
        <div
          className={`${styles.jar} ${settling ? styles.jarSettling : ""} ${
            canTapWish && onTapWish ? styles.jarArmed : ""
          }`}
          data-burn-jar=""
          // Option B: when the jar is armed, its slip buttons ARE the
          // assistive-tech path — the jar must stay reachable. Unarmed
          // (sealed, reveal, catch-up hold), the pile is decoration again.
          aria-hidden={canTapWish && onTapWish ? undefined : "true"}
        >
          {Array.from({ length: foldedCount }, (_, i) => {
            // Hand-varied, deterministic per slip (no Math.random — the
            // server and client must render the same slips): the tumbled
            // pile of the approved mock — a wide tilt, a sink, a size,
            // one of four warm paper tones. Allie rework round 3.
            const { tilt, sink, scale, tone } = slipVariation(i);
            // Where the slip settled: the deterministic floor slot (the
            // fixed pile of the Dec 20 walkthrough fix) — position and
            // stacking live on the rendered element itself.
            const slot = slipPileSlot(i);
            const slotStyle = {
              "--pile-x": `${slot.left}px`,
              "--pile-y": `${slot.bottom}px`,
              "--pile-z": slot.z,
            } as React.CSSProperties;
            const slipStyle = {
              "--tilt": `${tilt}deg`,
              "--sink": `${sink}px`,
              "--slip-scale": scale,
              "--paper-tone": tone,
              // The settle animation staggers per slip as it drops in.
              ...(settling ? { "--i": i } : null),
            } as React.CSSProperties;
            const slipClass = `${styles.slip} ${
              revealGlow && i === foldedCount - 1 ? styles.slipGlow : ""
            }`;
            // Option B (Allie, Dec 20): each slip is its own tap target —
            // she chooses which wish burns. The button carries the slot's
            // placement (its 6px padding rides outside the slip's box);
            // the visual slip span inside carries the look. The pile's LAST
            // slip is the keeper (ordinal 13): it never burns, so it is
            // never a tap target — a tap that would be silently refused
            // must never be offered. It stays visible, folded until the
            // reveal (the deck: "One of them is the one you keep").
            const isKeeper = i === foldedCount - 1;
            if (canTapWish && onTapWish && !isKeeper) {
              return (
                <button
                  key={i}
                  type="button"
                  className={styles.slipTap}
                  style={slotStyle}
                  aria-label={slipTapLabel(i, foldedCount - 1)}
                  onClick={() => onTapWish(i)}
                >
                  <span className={slipClass} style={slipStyle} />
                </button>
              );
            }
            return (
              <span key={i} className={slipClass} style={{ ...slotStyle, ...slipStyle }} />
            );
          })}
        </div>
        <div className={styles.content}>{children}</div>
        <div
          className={styles.progress}
          role="img"
          // Dec 20 sweep (Mae P1): the counter is read aloud every night —
          // pluralize the noun so 1 fires reads as "1 fire", not "1 fires".
          aria-label={`${burnedCount} ${burnedCount === 1 ? "fire" : "fires"} lit`}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={i}
              className={`${styles.dot} ${i < burnedCount ? styles.dotFilled : ""}`}
            />
          ))}
        </div>
        {burnSlot ? <div className={styles.burnAnchor}>{burnSlot}</div> : null}
        {/* The matchbox: Allie's real brass box (her photos, Dec 19): a slim
            rectangle of matte, hand-worked brass — brushed, gently
            irregular, never mirror-polished — with the long visible edge a
            solid band of metal (no striker window on it) and the short
            drawer slid open a breath, solid cobalt, no matches resting in
            the opening. */}
        <div className={styles.matchbox} aria-hidden="true" />
        {/* The ritual's fire: the candle stands on the sill beside the jar
            for as long as the jar holds slips (art_OAWQGxYU). The burn
            overlay's candle occupies the exact same spot — during a burn the
            two overlap; when the overlay's gutters out, this one remains. */}
        {foldedCount > 0 ? (
          <div
            className={`${styles.candle} ${candleUnlit ? styles.candleUnlit : ""}`}
            aria-hidden="true"
          >
            {candleUnlit ? <span className={styles.wick} /> : <RitualFlame dormant={candleDormant} />}
          </div>
        ) : null}
      </div>
      {/* Dec 20 sweep (punch item 8): the view correction lives BELOW the
          windowsill now — over the jar's lower right it collided with the
          illustration exactly where the eye lands after a burn. The picker
          still owns the sky's top layer while its dialog is open. */}
      {onCityPick ? (
        <div className={styles.viewRow}>
          <SkylinePicker currentId={skyline.id} onPick={onCityPick} />
        </div>
      ) : null}
    </div>
  );
}
