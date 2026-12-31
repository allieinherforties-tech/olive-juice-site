import { describe, expect, it } from "vitest";
import {
  NIGHT_COUNT,
  isRevealOpen,
  litNight,
} from "@/lib/nights";

/**
 * The burn window (approved timing change): each night's fire lights at
 * 8pm participant-local and stays burnable until the NEXT night's 8pm
 * lighting. Expectations are pinned to what each IANA zone actually does
 * on those dates — including a zone ahead of UTC, where the same UTC
 * instant can be a different night than in a US zone.
 */

/** A UTC instant whose UTC clock reads as given, e.g. utc("2026-12-21T01:00"). */
function utc(iso: string): Date {
  return new Date(`${iso}:00Z`);
}

function utcOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const read = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second"),
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** A UTC instant that reads as the given local wall time in the zone. */
function localAt(localIso: string, timeZone: string): Date {
  const asUtc = new Date(`${localIso}:00Z`).getTime();
  let guess = asUtc;
  // Two passes converge even across a zone's offset boundaries.
  for (let i = 0; i < 2; i++) {
    guess = asUtc - utcOffsetMinutes(new Date(guess), timeZone) * 60_000;
  }
  return new Date(guess);
}

describe("litNight — before the first fire", () => {
  it("refuses to light anything before Dec 21, 8pm local (US zone)", () => {
    const zone = "America/New_York";
    expect(litNight(localAt("2026-12-20T23:59", zone), zone)).toBe(0);
    // The old day-granular clock lit night 1 at local midnight; the fire
    // lights at 8pm, so Dec 21 daytime is still night 0.
    expect(litNight(localAt("2026-12-21T12:00", zone), zone)).toBe(0);
    expect(litNight(localAt("2026-12-21T19:59", zone), zone)).toBe(0);
  });

  it("refuses before the first fire for a zone ahead of UTC too", () => {
    const zone = "Australia/Sydney";
    expect(litNight(localAt("2026-12-21T09:00", zone), zone)).toBe(0);
    expect(litNight(localAt("2026-12-21T19:59", zone), zone)).toBe(0);
  });
});

describe("litNight — the 8pm boundary, both sides", () => {
  it("lights night 1 at exactly 8pm local on Dec 21 (US zone)", () => {
    const zone = "America/New_York";
    expect(litNight(localAt("2026-12-21T20:00", zone), zone)).toBe(1);
    expect(litNight(localAt("2026-12-21T20:01", zone), zone)).toBe(1);
  });

  it("lights night 1 at exactly 8pm local on Dec 21 (zone ahead of UTC)", () => {
    const zone = "Australia/Sydney";
    expect(litNight(localAt("2026-12-21T20:00", zone), zone)).toBe(1);
  });

  it("the same UTC instant can be different nights for different participants", () => {
    // 2026-12-22T00:00Z is Dec 21 19:00 in New York (night 0) and
    // Dec 22 11:00 in Sydney (night 1's window, already deep in).
    expect(litNight(utc("2026-12-22T00:00"), "America/New_York")).toBe(0);
    expect(litNight(utc("2026-12-22T00:00"), "Australia/Sydney")).toBe(1);
  });
});

describe("litNight — inside the window and its close", () => {
  it("a wish stays burnable deep into the next day (24-hour window)", () => {
    const zone = "America/Los_Angeles";
    expect(litNight(localAt("2026-12-21T23:30", zone), zone)).toBe(1);
    expect(litNight(localAt("2026-12-22T09:00", zone), zone)).toBe(1);
    expect(litNight(localAt("2026-12-22T19:59", zone), zone)).toBe(1);
  });

  it("the next night's 8pm lighting closes the window exactly", () => {
    const zone = "America/New_York";
    expect(litNight(localAt("2026-12-22T19:59", zone), zone)).toBe(1);
    expect(litNight(localAt("2026-12-22T20:00", zone), zone)).toBe(2);
  });

  it("keeps counting through the ritual's nights", () => {
    const zone = "America/New_York";
    expect(litNight(localAt("2026-12-31T20:00", zone), zone)).toBe(11);
    // Jan 1's 8pm lighting: night 12, the last burn night.
    expect(litNight(localAt("2027-01-01T20:00", zone), zone)).toBe(12);
    expect(litNight(localAt("2027-01-02T19:59", zone), zone)).toBe(12);
    // The reveal night lights Jan 2 at 8pm local.
    expect(litNight(localAt("2027-01-02T20:00", zone), zone)).toBe(NIGHT_COUNT);
  });
});

describe("isRevealOpen", () => {
  it("stays closed before night twelve — before local Jan 1 at 8pm", () => {
    // Allie's Dec 31 spec change: night 12 lights at 8pm local Jan 1 —
    // one night earlier than the calendar's night 13. Night 11 (Dec 31
    // past 8pm) still holds the keeper closed, even with twelve burns.
    expect(isRevealOpen(11, 12)).toBe(false);
  });

  it("the thirteenth wish stays sealed until night 12 lights locally", () => {
    // Jan 1 7pm local still runs night 11 — the keeper stays sealed.
    // Night 12 lights at 8pm local Jan 1 (2027-01-02T01:00 New York):
    // the same moment, twelve burns done, the keepsake opens.
    const zone = "America/New_York";
    expect(litNight(localAt("2027-01-01T19:00", zone), zone)).toBe(11);
    expect(litNight(localAt("2027-01-02T01:00", zone), zone)).toBe(12);
    expect(isRevealOpen(11, 12)).toBe(false);
    expect(isRevealOpen(12, 12)).toBe(true);
  });

  it("stays closed with burns outstanding — even on the reveal night", () => {
    expect(isRevealOpen(12, 11)).toBe(false);
    expect(isRevealOpen(13, 11)).toBe(false);
  });

  it("opens on night twelve after twelve burns", () => {
    expect(isRevealOpen(12, 12)).toBe(true);
  });

  it("stays open after night twelve", () => {
    expect(isRevealOpen(13, 12)).toBe(true);
    expect(isRevealOpen(14, 12)).toBe(true);
  });
});
