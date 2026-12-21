/**
 * The optional calendar add (Allie's approved upgrade): a
 * per-participant .ics with one event per ritual night, served by
 * /api/calendar. Pure module — the route owns the fetch and the
 * response; every string and date here is computable without a network
 * or a store, so the fidelity tests run on the exact bytes shipped.
 *
 * Floating local time is the point: DTSTART/DTEND carry no `Z` and no
 * TZID, so each event renders at the attendee's own 8pm wall clock —
 * Allie's requirement, "a reminder that pops up at 8pm local time" —
 * and the ritual stays at 8pm when a participant travels. Never emit a
 * per-participant TZID or a UTC-converted stamp; either would move the
 * event for everyone else.
 */

import { LIGHTING_HOUR_LOCAL, ritualNightLocalDate } from "./nights";

/** Minutes the night's event runs past its 8pm start. */
const EVENT_DURATION_MINUTES = 15;

/**
 * The reminder's lead: a popup AT 8pm sharp (PT0M), matching the
 * nightly email's landing moment — a 5-minute lead would fire before
 * the ritual opens and train her to swipe the alert away.
 */
const ALARM_TRIGGER = "PT0M";

/** The download's filename, per the calendar spec. */
export const ICS_FILENAME = "13-wishes.ics";

/** The iCalendar PRODID — the product identity for this app's invites. */
const PRODID = "-//Olive Juice Digital//13 Wishes 1.0//EN";

export interface CalendarEvent {
  night: number;
  /** Floating local wall clock, YYYY-MM-DD (the night's own date). */
  localDate: string;
  title: string;
  description: string;
  url: string;
}

/**
 * The 13 event titles — short enough for calendar chrome, the app's
 * voice ("Night N - light a wish" style; night 13 is the reveal).
 * DRAFTS for Allie's copyedit: she renames in the Copy Deck workbook
 * (13 Wishes Copy Deck, surface 16) and the generator follows.
 */
export const CALENDAR_EVENT_TITLES: readonly string[] = [
  "Night 1 - light a wish",
  "Night 2 - light a wish",
  "Night 3 - light a wish",
  "Night 4 - light a wish",
  "Night 5 - light a wish",
  "Night 6 - light a wish",
  "Night 7 - light a wish",
  "Night 8 - light a wish",
  "Night 9 - light a wish",
  "Night 10 - light a wish",
  "Night 11 - light a wish",
  "Night 12 - light a wish",
  "Night 13 - your reveal",
];

export const CALENDAR_CALENDAR_NAME = "13 Wishes - the ritual";
export const CALENDAR_DESCRIPTION_PREFIX = "Your ritual tonight: ";

/**
 * The 13 events, nights 1–13 in order: nights 1–12 are the burns,
 * night 13 the reveal. Night N lights at 8pm local on the ritual's own
 * date mapping (Dec 21 + N−1 days — night 12 is Jan 1's burn, night 13
 * the Jan 2 reveal). Floating times throughout. Titles and description
 * carry no participant content — the ics never holds wish text.
 */
export function calendarEvents(entryUrl: string): CalendarEvent[] {
  return CALENDAR_EVENT_TITLES.map((title, i) => ({
    night: i + 1,
    localDate: ritualNightLocalDate(i + 1),
    title,
    description: `${CALENDAR_DESCRIPTION_PREFIX}${entryUrl}`,
    url: entryUrl,
  }));
}

/** Escape one text value per RFC 5545 §3.3.11 (TEXT). */
function escapeText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

/** Fold one content line at 75 octets (§3.1) with the standard CRLF-space continuation. */
function foldLine(line: string): string {
  const octets = Buffer.from(line, "utf8");
  if (octets.length <= 75) return line;
  const chunks: string[] = [];
  let start = 0;
  while (start < octets.length) {
    let end = Math.min(start + 75, octets.length);
    // Never split a UTF-8 multi-byte sequence across folds.
    while (end < octets.length && (octets[end] & 0xc0) === 0x80) end -= 1;
    chunks.push(octets.subarray(start, end).toString("utf8"));
    start = end;
  }
  return chunks.join("\r\n ");
}

/** Two digits, zero-padded. */
function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * One event's floating DTSTART/DTEND pair: local wall clock, no `Z`, no
 * TZID — the form that renders at each attendee's own 8pm.
 */
export function eventFloatingTimes(localDate: string): {
  dtstart: string;
  dtend: string;
} {
  const [y, m, d] = localDate.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, LIGHTING_HOUR_LOCAL, 0, 0));
  const end = new Date(start.getTime() + EVENT_DURATION_MINUTES * 60 * 1000);
  const stamp = (t: Date): string =>
    `${t.getUTCFullYear()}${pad2(t.getUTCMonth() + 1)}${pad2(t.getUTCDate())}T${pad2(
      t.getUTCHours(),
    )}${pad2(t.getUTCMinutes())}00`;
  return { dtstart: stamp(start), dtend: stamp(end) };
}

/**
 * The full calendar: one VEVENT per night with a popup alarm, folded,
 * CRLF-terminated per RFC 5545. Deterministic — the UID is the night
 * number in a fixed namespace, so re-downloading never duplicates
 * events in a subscriber's calendar.
 */
export function buildRitualIcs(entryUrl: string): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(CALENDAR_CALENDAR_NAME)}`,
  ];
  for (const event of calendarEvents(entryUrl)) {
    const { dtstart, dtend } = eventFloatingTimes(event.localDate);
    lines.push(
      "BEGIN:VEVENT",
      `UID:night-${event.night}-13wishes@wishes.olivejuice.digital`,
      `DTSTAMP:${dtstart}`,
      `DTSTART:${dtstart}`,
      `DTEND:${dtend}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      `URL:${event.url}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(event.title)}`,
      `TRIGGER;RELATED=START:${ALARM_TRIGGER}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
