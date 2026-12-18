import { describe, expect, it } from "vitest";
import { NIGHT_COUNT, isRevealOpen, ritualNight } from "@/lib/nights";

function utc(date: string): Date {
  return new Date(`${date}T20:00:00Z`);
}

const FIRST_BURN = utc("2026-12-21");

describe("ritualNight", () => {
  it("is 0 the day before the first burn", () => {
    expect(ritualNight(utc("2026-12-20"), FIRST_BURN)).toBe(0);
  });

  it("is 1 on the first burn night", () => {
    expect(ritualNight(utc("2026-12-21"), FIRST_BURN)).toBe(1);
  });

  it("is 11 on the second-to-last burn night", () => {
    expect(ritualNight(utc("2026-12-31"), FIRST_BURN)).toBe(11);
  });

  it("is 12 on the last burn night", () => {
    expect(ritualNight(utc("2027-01-01"), FIRST_BURN)).toBe(12);
  });

  it("is 13 on the reveal night", () => {
    expect(ritualNight(utc("2027-01-02"), FIRST_BURN)).toBe(NIGHT_COUNT);
  });
});

describe("isRevealOpen", () => {
  it("stays closed before the thirteenth night", () => {
    expect(isRevealOpen(12, 12)).toBe(false);
  });

  it("stays closed with burns outstanding", () => {
    expect(isRevealOpen(13, 11)).toBe(false);
  });

  it("opens on the thirteenth night after twelve burns", () => {
    expect(isRevealOpen(13, 12)).toBe(true);
  });

  it("stays open after the thirteenth night", () => {
    expect(isRevealOpen(14, 12)).toBe(true);
  });
});
