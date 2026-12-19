import { describe, expect, it } from "vitest";
import { currentRitualNight, inSendWindow } from "@/lib/email/scheduler";
import {
  FIRST_BURN_LOCAL_DATE,
  localDate,
  localHour,
} from "@/lib/nights";

/**
 * Timezone-scheduling unit tests (spec D6). Times are pinned as UTC
 * instants; every expectation is derived from what the IANA zone actually
 * does on that date — including the southern-hemisphere DST case, since
 * the ritual window sits inside Australia's DST regime.
 */

/** An instant whose UTC clock reads as given, e.g. utc("2026-12-21T01:00Z"). */
function utc(iso: string): Date {
  return new Date(iso);
}

describe("localDate/localHour", () => {
  it("resolves the local calendar date in a US zone", () => {
    // 2026-12-22T02:00Z is 2026-12-21 21:00 in New York (EST, UTC-5).
    expect(localDate(utc("2026-12-22T02:00:00Z"), "America/New_York")).toBe(
      "2026-12-21",
    );
    expect(localHour(utc("2026-12-22T02:00:00Z"), "America/New_York")).toBe(21);
  });

  it("crosses the date line correctly for a zone ahead of UTC", () => {
    // 2026-12-21T15:00Z is 2026-12-22 02:00 in Sydney (AEDT, UTC+11).
    expect(localDate(utc("2026-12-21T15:00:00Z"), "Australia/Sydney")).toBe(
      "2026-12-22",
    );
  });
});

describe("currentRitualNight", () => {
  it("is 1 on the first burn night in the participant's timezone", () => {
    // 2026-12-21 20:00 EST = 2026-12-22T01:00Z.
    expect(
      currentRitualNight(utc("2026-12-22T01:00:00Z"), "America/New_York"),
    ).toBe(1);
  });

  it("is still night 1 for a west-coast participant hours later", () => {
    // 2026-12-21 20:00 PST = 2026-12-22T04:00Z — same ritual night.
    expect(
      currentRitualNight(utc("2026-12-22T04:00:00Z"), "America/Los_Angeles"),
    ).toBe(1);
  });

  it("is 13 on the reveal night", () => {
    // 2027-01-02 20:00 EST = 2027-01-03T01:00Z.
    expect(
      currentRitualNight(utc("2027-01-03T01:00:00Z"), "America/New_York"),
    ).toBe(13);
  });

  it("is before the ritual for a participant whose Dec 20 hasn't ended", () => {
    // 2026-12-21T04:00Z is 23:00 Dec 20 in New York — the ritual hasn't
    // started for them yet.
    expect(
      currentRitualNight(utc("2026-12-21T04:00:00Z"), "America/New_York"),
    ).toBe(0);
  });

  it("is past the ritual after the reveal night", () => {
    expect(
      currentRitualNight(utc("2027-01-04T01:00:00Z"), "America/New_York"),
    ).toBe(14);
  });

  it("handles a participant added mid-ritual the same as anyone", () => {
    // Scheduling is a pure function of (now, timezone); when a participant
    // joined has no effect on which night they're in.
    // 2026-12-25T01:00Z is 19:00 Dec 24 in Chicago (UTC-6) — night 4.
    const night = currentRitualNight(
      utc("2026-12-25T01:00:00Z"),
      "America/Chicago",
    );
    expect(night).toBe(4);
  });

  it("agrees with the pinned first-burn date", () => {
    expect(FIRST_BURN_LOCAL_DATE).toBe("2026-12-21");
  });
});

describe("inSendWindow", () => {
  it("is true during the local 8pm hour", () => {
    // 20:00 EST = 01:00Z next day.
    expect(inSendWindow(utc("2026-12-22T01:00:00Z"), "America/New_York")).toBe(
      true,
    );
    // 20:59 EST = 01:59Z next day — still the window.
    expect(inSendWindow(utc("2026-12-22T01:59:00Z"), "America/New_York")).toBe(
      true,
    );
  });

  it("is false outside the local 8pm hour", () => {
    expect(inSendWindow(utc("2026-12-22T02:00:00Z"), "America/New_York")).toBe(
      false,
    );
  });

  it("fires for the same global instant at different zones at most once each", () => {
    // 2026-12-22T01:00Z: 8pm Dec 21 in New York, but 3pm in LA.
    expect(inSendWindow(utc("2026-12-22T01:00:00Z"), "America/New_York")).toBe(
      true,
    );
    expect(
      inSendWindow(utc("2026-12-22T01:00:00Z"), "America/Los_Angeles"),
    ).toBe(false);
  });

  it("handles a southern-hemisphere DST regime inside the window", () => {
    // Sydney is UTC+11 (AEDT) on Dec 21 — its summer. 8pm AEDT = 09:00Z.
    expect(inSendWindow(utc("2026-12-21T09:00:00Z"), "Australia/Sydney")).toBe(
      true,
    );
  });

  it("handles a zone that stays on standard time (Phoenix)", () => {
    // Phoenix is UTC-7 year-round; 8pm MST = 03:00Z next day.
    expect(inSendWindow(utc("2026-12-22T03:00:00Z"), "America/Phoenix")).toBe(
      true,
    );
  });

  it("keeps the US window inside one DST regime across the ritual", () => {
    // Dec 21 and Jan 2 are both standard time in US zones; the offset
    // must be identical, which is what makes the 8pm hour stable.
    const dec21 = localHour(utc("2026-12-22T01:00:00Z"), "America/New_York");
    const jan2 = localHour(utc("2027-01-03T01:00:00Z"), "America/New_York");
    expect(dec21).toBe(20);
    expect(jan2).toBe(20);
  });
});
