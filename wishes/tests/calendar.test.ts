import { describe, expect, it } from "vitest";
import {
  CALENDAR_EVENT_TITLES,
  buildRitualIcs,
  calendarEvents,
  eventFloatingTimes,
  ICS_FILENAME,
} from "@/lib/calendar";
import { ritualNightLocalDate } from "@/lib/nights";

/**
 * Calendar-generator tests (the optional calendar add): floating 8pm
 * local times (no Z, no TZID), 13 events on the ritual's own dates,
 * a popup alarm on each, the entry URL on every event, and no wish
 * text anywhere in the payload.
 */

const ENTRY = "https://wishes.olivejuice.digital/ritual";

/** Unfold per RFC 5545 §3.1: a CRLF-space continuation joins to its line. */
function unfold(ics: string): string[] {
  return ics
    .split("\r\n")
    .filter((line) => line !== "")
    .reduce<string[]>((acc, line) => {
      if (line.startsWith(" ") && acc.length > 0) {
        acc[acc.length - 1] += line.slice(1);
      } else {
        acc.push(line);
      }
      return acc;
    }, []);
}

describe("ritualNightLocalDate", () => {
  it("maps night 1 to Dec 21 and walks one day per night", () => {
    expect(ritualNightLocalDate(1)).toBe("2026-12-21");
    expect(ritualNightLocalDate(2)).toBe("2026-12-22");
    expect(ritualNightLocalDate(11)).toBe("2026-12-31");
  });

  it("crosses the January year boundary: night 12 is Jan 1, night 13 the reveal", () => {
    expect(ritualNightLocalDate(12)).toBe("2027-01-01");
    expect(ritualNightLocalDate(13)).toBe("2027-01-02");
  });

  it("throws outside nights 1-13", () => {
    expect(() => ritualNightLocalDate(0)).toThrow();
    expect(() => ritualNightLocalDate(14)).toThrow();
  });
});

describe("eventFloatingTimes", () => {
  it("emits floating local times: 20:00-20:15, no Z, no TZID", () => {
    const times = eventFloatingTimes("2026-12-21");
    expect(times.dtstart).toBe("20261221T200000");
    expect(times.dtend).toBe("20261221T201500");
    expect(times.dtstart.endsWith("Z")).toBe(false);
    expect(times.dtend.endsWith("Z")).toBe(false);
  });

  it("stays floating across the January boundary", () => {
    const times = eventFloatingTimes("2027-01-01");
    expect(times.dtstart).toBe("20270101T200000");
    expect(times.dtend).toBe("20270101T201500");
  });
});

describe("calendarEvents", () => {
  it("builds 13 events with the entry URL on each", () => {
    const events = calendarEvents(ENTRY);
    expect(events).toHaveLength(13);
    for (const event of events) {
      expect(event.url).toBe(ENTRY);
      expect(event.description).toContain(ENTRY);
      // No [Name] tokens, no participant content, no privacy language
      // (the URL's own "wishes" host excluded — whole words only).
      expect(event.title).not.toMatch(/\[Name\]|\{first name\}/);
      expect(event.description).not.toMatch(
        /\b(private|encrypted|unread|kept|secret)\b/i,
      );
    }
  });

  it("carries the deck's draft titles in night order", () => {
    const events = calendarEvents(ENTRY);
    expect(events.map((e) => e.title)).toEqual(CALENDAR_EVENT_TITLES);
    expect(CALENDAR_EVENT_TITLES[12]).toBe("Night 13 - your reveal");
  });
});

describe("buildRitualIcs", () => {
  const ics = buildRitualIcs(ENTRY);
  const lines = unfold(ics);

  it("is CRLF-terminated and version 2.0", () => {
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics).not.toContain("\n[^\r]");
    expect(lines).toContain("BEGIN:VCALENDAR");
    expect(lines).toContain("VERSION:2.0");
    expect(lines).toContain("END:VCALENDAR");
  });

  it("has exactly 13 VEVENTs with floating times and no Z suffix anywhere", () => {
    expect(lines.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(13);
    expect(lines.filter((l) => l === "END:VEVENT")).toHaveLength(13);
    expect(ics.includes("TZID")).toBe(false);
    const dtStarts = lines.filter((l) => l.startsWith("DTSTART"));
    expect(dtStarts.every((l) => l.startsWith("DTSTART:") && !l.endsWith("Z"))).toBe(
      true,
    );
  });

  it("dates the nights Dec 21 through Jan 2 in order", () => {
    const dates = lines
      .filter((l) => l.startsWith("DTSTART:"))
      .map((l) => l.slice("DTSTART:".length, "DTSTART:".length + 8));
    expect(dates[0]).toBe("20261221");
    expect(dates[11]).toBe("20270101");
    expect(dates[12]).toBe("20270102");
  });

  it("rides a popup VALARM on every event, trigger at start", () => {
    expect(lines.filter((l) => l === "BEGIN:VALARM")).toHaveLength(13);
    for (const trigger of lines.filter((l) =>
      l.startsWith("TRIGGER;RELATED=START:"),
    )) {
      expect(trigger).toBe("TRIGGER;RELATED=START:PT0M");
    }
  });

  it("carries the entry URL in both URL and DESCRIPTION (event + its alarm)", () => {
    // Each event's DESCRIPTION plus its VALARM's alarm text: 26 total.
    expect(lines.filter((l) => l.startsWith("DESCRIPTION:"))).toHaveLength(26);
    expect(lines.filter((l) => l === `URL:${ENTRY}`)).toHaveLength(13);
    expect(
      lines.filter((l) => l.startsWith("DESCRIPTION:")).every((l) => {
        const value = l.slice("DESCRIPTION:".length);
        return value.includes(ENTRY) || value.includes("Night ");
      }),
    ).toBe(true);
  });

  it("never carries wish text — titles, times, and the link only", () => {
    // The only participant strings the ics could leak are wishes; the
    // payload here is built from constants, but the test pins the
    // contract: no SUMMARY/DESCRIPTION line outside the known set.
    const summaries = lines
      .filter((l) => l.startsWith("SUMMARY:"))
      .map((l) => l.slice("SUMMARY:".length));
    expect(summaries).toEqual([...CALENDAR_EVENT_TITLES]);
    // No wish-looking prose in the whole payload.
    for (const line of lines) {
      expect(line).not.toMatch(/Wish \d+\./);
    }
  });

  it("is deterministic — same input, same bytes", () => {
    expect(buildRitualIcs(ENTRY)).toBe(ics);
  });

  it("names the download 13-wishes.ics", () => {
    expect(ICS_FILENAME).toBe("13-wishes.ics");
  });
});
