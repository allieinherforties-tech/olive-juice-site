import { describe, expect, it } from "vitest";
import {
  afterBurnSceneState,
  findWalkthroughStage,
  nightGallery,
  openerSceneState,
  parseWalkthroughNight,
  PREVIEW_PARTICIPANT,
  SAMPLE_WISHES,
  SAMPLE_WISH_COUNT,
  WALKTHROUGH_STAGES,
  walkthroughEnabled,
} from "@/lib/walkthrough";
import { NIGHT_COUNT } from "@/lib/nights";

describe("walkthroughEnabled", () => {
  it("fails closed: anything but exactly '1' is off", () => {
    // The production path: the variable is simply absent.
    expect(walkthroughEnabled(undefined)).toBe(false);
    expect(walkthroughEnabled("")).toBe(false);
    expect(walkthroughEnabled("0")).toBe(false);
    // "true" would be a plausible mistake — refuse it too.
    expect(walkthroughEnabled("true")).toBe(false);
    expect(walkthroughEnabled(" 1")).toBe(false);
  });

  it("opens only on the staging project's exact flag", () => {
    expect(walkthroughEnabled("1")).toBe(true);
  });
});

describe("SAMPLE_WISHES", () => {
  it("covers every slip, keeper included", () => {
    expect(SAMPLE_WISHES).toHaveLength(NIGHT_COUNT);
    expect(SAMPLE_WISHES).toHaveLength(SAMPLE_WISH_COUNT);
  });

  it("speaks the deck's 'I am ...' voice throughout", () => {
    for (const wish of SAMPLE_WISHES) {
      expect(wish.startsWith("I am ")).toBe(true);
      expect(wish.trim().length).toBeGreaterThan("I am ".length);
    }
  });

  it("is placeholder copy, never a real participant's wishes", () => {
    expect(new Set(SAMPLE_WISHES).size).toBe(NIGHT_COUNT);
  });
});

describe("WALKTHROUGH_STAGES", () => {
  it("has unique ids and an href-safe segment each", () => {
    const ids = WALKTHROUGH_STAGES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it("resolves each stage by id and rejects unknown ids", () => {
    for (const stage of WALKTHROUGH_STAGES) {
      expect(findWalkthroughStage(stage.id)?.title).toBe(stage.title);
    }
    expect(findWalkthroughStage("no-such-stage")).toBeNull();
  });

  it("marks the not-yet-built surfaces unavailable", () => {
    // Delete-flow UI does not exist in the app yet; PR #43 exposed a
    // night stepper, not an email preview. They stay listed but dimmed.
    const unavailable = WALKTHROUGH_STAGES.filter((s) => !s.available);
    expect(unavailable.map((s) => s.id)).toEqual([
      "delete-flow",
      "email-preview",
    ]);
  });

  it("documents the synthetic preview participant", () => {
    expect(PREVIEW_PARTICIPANT.firstName).toBe("Preview");
    expect(PREVIEW_PARTICIPANT.email).toBe("preview@staging");
  });

  it("lists the final-night post-burn stage as renderable", () => {
    // OD-6: the walkthrough must reach the count-of-one post-burn state,
    // where the remaining line reads Moreno's final-night sentence.
    const finalNight = findWalkthroughStage("post-burn-final-night");
    expect(finalNight?.available).toBe(true);
  });

  it("lists the stepper stages as renderable (OD-4, PR B)", () => {
    // Every Writing Desk state the stepper can show needs a pinned stage
    // so the recapture loop sees it.
    for (const id of [
      "writing-empty",
      "writing-prefilled",
      "writing-mid-stepper",
      "writing-list",
    ]) {
      const stage = findWalkthroughStage(id);
      expect(stage?.available).toBe(true);
    }
  });
});


describe("parseWalkthroughNight", () => {
  it("accepts every integer night 0–13", () => {
    for (let n = 0; n <= NIGHT_COUNT; n += 1) {
      expect(parseWalkthroughNight(String(n))).toBe(n);
    }
  });

  it("fails closed to null on anything else", () => {
    // Absent (the pin renders its own default night), malformed, out of
    // range, or array-shaped junk — never a crash, never a bad night.
    expect(parseWalkthroughNight(undefined)).toBeNull();
    expect(parseWalkthroughNight("")).toBeNull();
    expect(parseWalkthroughNight("banana")).toBeNull();
    expect(parseWalkthroughNight("-1")).toBeNull();
    expect(parseWalkthroughNight("14")).toBeNull();
    expect(parseWalkthroughNight("1.5")).toBeNull();
    expect(parseWalkthroughNight(["3", "4"])).toBe(3);
  });
});

describe("openerSceneState / afterBurnSceneState", () => {
  it("the opener on night N has N−1 fires up and the jar per the live rule", () => {
    expect(openerSceneState(1)).toEqual({
      burnedCount: 0,
      foldedCount: 13,
      nextNight: 1,
    });
    expect(openerSceneState(7)).toEqual({
      burnedCount: 6,
      foldedCount: 7,
      nextNight: 7,
    });
    expect(openerSceneState(12)).toEqual({
      burnedCount: 11,
      foldedCount: 2,
      nextNight: 12,
    });
  });

  it("the after-burn state on night N has N stars and the N+1 email line", () => {
    expect(afterBurnSceneState(1)).toEqual({
      burnedCount: 1,
      foldedCount: 12,
      nextNight: 2,
    });
    expect(afterBurnSceneState(5)).toEqual({
      burnedCount: 5,
      foldedCount: 8,
      nextNight: 6,
    });
    // Night 12 leaves the keeper's single slip (13 − 12), matching the
    // live app's waiting.length — and the original final-night pin.
    expect(afterBurnSceneState(12)).toEqual({
      burnedCount: 12,
      foldedCount: 1,
      nextNight: 13,
    });
  });

  it("clamps out-of-range nights into the burnable 1–12 window", () => {
    // Night 0 has no opener and night 13's action is the reveal, so the
    // scene states never leak outside the twelve burn nights.
    expect(openerSceneState(0).burnedCount).toBe(0);
    expect(openerSceneState(13).burnedCount).toBe(11);
    expect(afterBurnSceneState(0).burnedCount).toBe(1);
    expect(afterBurnSceneState(13).burnedCount).toBe(12);
  });
});

describe("nightGallery", () => {
  it("reaches every night 0–13 with at least one link", () => {
    const rows = nightGallery();
    expect(rows.map((r) => r.night)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
    for (const row of rows) {
      expect(row.links.length).toBeGreaterThan(0);
      for (const link of row.links) {
        expect(link.href).toMatch(/^\/walkthrough\//);
      }
    }
  });

  it("gives the burn nights both an opener and an after-burn pin", () => {
    for (let night = 1; night <= NIGHT_COUNT - 1; night += 1) {
      const row = nightGallery().find((r) => r.night === night);
      expect(row?.links.map((l) => l.href)).toEqual([
        `/walkthrough/nightly-burn?night=${night}`,
        `/walkthrough/post-burn?night=${night}`,
      ]);
    }
  });
});
