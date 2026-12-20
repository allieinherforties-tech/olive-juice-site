import { describe, expect, it } from "vitest";
import {
  persistedNightAnchor,
  previewNightOverride,
  stepNight,
  storeNightAnchor,
} from "@/lib/burnPreview";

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

describe("persistedNightAnchor", () => {
  /** A minimal localStorage stand-in backed by a plain map. */
  function fakeStorage(initial: Record<string, string> = {}) {
    const map = new Map(Object.entries(initial));
    return {
      getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
  }

  it("fails closed: never reads storage without the preview flag", () => {
    const storage = fakeStorage({ "wishes.nightAnchor": "7" });
    expect(persistedNightAnchor(false, storage)).toBeNull();
    expect(persistedNightAnchor(false, null)).toBeNull();
  });

  it("reads the anchor when the preview flag is on", () => {
    expect(persistedNightAnchor(true, fakeStorage({ "wishes.nightAnchor": "5" }))).toBe(5);
    expect(persistedNightAnchor(true, fakeStorage())).toBeNull();
    expect(persistedNightAnchor(true, null)).toBeNull();
  });

  it("drops malformed values instead of trusting them", () => {
    expect(persistedNightAnchor(true, fakeStorage({ "wishes.nightAnchor": "abc" }))).toBeNull();
    expect(persistedNightAnchor(true, fakeStorage({ "wishes.nightAnchor": "14" }))).toBeNull();
    expect(persistedNightAnchor(true, fakeStorage({ "wishes.nightAnchor": "-1" }))).toBeNull();
    expect(persistedNightAnchor(true, fakeStorage({ "wishes.nightAnchor": "3.5" }))).toBeNull();
  });
});

describe("storeNightAnchor", () => {
  function fakeStorage() {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
  }

  it("writes and clears the anchor, and never touches storage without the flag", () => {
    const on = fakeStorage();
    storeNightAnchor(true, on, 9);
    expect(on.map.get("wishes.nightAnchor")).toBe("9");
    storeNightAnchor(true, on, null);
    expect(on.map.has("wishes.nightAnchor")).toBe(false);

    const off = fakeStorage();
    storeNightAnchor(false, off, 9);
    expect(off.map.size).toBe(0);
  });
});
