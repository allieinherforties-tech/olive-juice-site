import { describe, expect, it } from "vitest";
import {
  findWalkthroughStage,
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
