import { describe, expect, it } from "vitest";
import { previewNightOverride, stepNight } from "@/lib/burnPreview";

describe("previewNightOverride", () => {
  it("fails closed: ignores the URL entirely when the preview flag is off", () => {
    // The production path: BURN_PREVIEW absent, any ?night in the URL.
    expect(previewNightOverride(false, "?night=13")).toBeNull();
    expect(previewNightOverride(false, "?night=1")).toBeNull();
    expect(previewNightOverride(false, "")).toBeNull();
  });

  it("parses the night param when the preview flag is on", () => {
    expect(previewNightOverride(true, "?night=1")).toBe(1);
    expect(previewNightOverride(true, "?night=13")).toBe(13);
  });

  it("stays null for garbage, negatives, or a missing param", () => {
    expect(previewNightOverride(true, "?night=abc")).toBeNull();
    expect(previewNightOverride(true, "?night=-2")).toBeNull();
    expect(previewNightOverride(true, "?night=1.5")).toBeNull();
    expect(previewNightOverride(true, "")).toBeNull();
  });
});

describe("stepNight", () => {
  it("steps one night at a time", () => {
    expect(stepNight(1, 1)).toBe(2);
    expect(stepNight(1, -1)).toBe(0);
  });

  it("clamps to the ritual's 0–13 range", () => {
    expect(stepNight(0, -1)).toBe(0);
    expect(stepNight(13, 1)).toBe(13);
  });
});
