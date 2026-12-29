import { describe, expect, it } from "vitest";
import type { ParticipantRecord, SendLogRecord } from "@/lib/db/store";
import { NIGHT_COUNT } from "@/lib/nights";
import {
  InvalidNightFlag,
  isQaEmail,
  parseFlags,
  parseNight,
  selectNightRecipients,
} from "../../scripts/send-night";

function participant(overrides: Partial<ParticipantRecord> = {}): ParticipantRecord {
  return {
    id: "p-1",
    email: "friend@example.com",
    firstName: "Friend",
    timezone: "America/New_York",
    cityKey: "new-york",
    createdAt: new Date("2026-12-20T00:00:00Z"),
    unsubscribedAt: null,
    ...overrides,
  };
}

function sent(night: number): SendLogRecord {
  return {
    night,
    participantId: "p-1",
    sentAt: new Date("2026-12-26T20:00:00-05:00"),
    status: "sent",
  };
}

describe("isQaEmail", () => {
  it.each([
    "mae-qa2@olivejuice.digital",
    "staging-qa+burn48@olivejuice.digital",
    "qa-e2e-something@olivejuice.digital",
    "qa-coldload+night7@olivejuice.digital",
    "MAE-QA2@olivejuice.digital",
  ])("excludes %s", (email) => {
    expect(isQaEmail(email)).toBe(true);
  });

  it.each([
    "friend@example.com",
    "staging@olivejuice.digital",
    "qa@olivejuice.digital",
  ])("includes real participants like %s", (email) => {
    expect(isQaEmail(email)).toBe(false);
  });
});

describe("parseNight", () => {
  it.each(["1", "7", String(NIGHT_COUNT)])("accepts the in-range night %s", (value) => {
    expect(parseNight(value)).toBe(Number(value));
  });

  it.each(["0", "-1", "14", "7.5", "seven", ""])("rejects %s", (value) => {
    expect(() => parseNight(value)).toThrow(InvalidNightFlag);
  });
});

describe("parseFlags", () => {
  it("requires --night", () => {
    expect(() => parseFlags([])).toThrow(/--night=N is required/);
    expect(() => parseFlags(["--send"])).toThrow(/--night=N is required/);
  });

  it("parses --night, --tz, and --send together", () => {
    const flags = parseFlags(["--night=9", "--tz=Europe/Berlin", "--send"]);
    expect(flags).toEqual({ night: 9, timezone: "Europe/Berlin", send: true });
  });

  it("defaults to dry run and no timezone filter", () => {
    expect(parseFlags(["--night=3"])).toEqual({ night: 3, send: false });
    expect(parseFlags(["--night=3", "--dry-run"])).toEqual({ night: 3, send: false });
  });

  it("rejects an out-of-range or malformed --night", () => {
    expect(() => parseFlags(["--night=14"])).toThrow(InvalidNightFlag);
    expect(() => parseFlags(["--night=x"])).toThrow(InvalidNightFlag);
  });

  it("rejects unknown flags", () => {
    expect(() => parseFlags(["--night=7", "--force"])).toThrow(/unknown flag: --force/);
  });
});

describe("selectNightRecipients", () => {
  it("selects a participant with no send history for the requested night", () => {
    const result = selectNightRecipients([participant()], { night: 7 }, () => [sent(6)]);
    expect(result.recipients).toHaveLength(1);
    expect(result.nextNightAhead).toHaveLength(0);
  });

  it("selects the same participant for a different night on the same log", () => {
    // Parameterized: night 9 selection ignores night-7 history and vice versa.
    const log = [sent(7)];
    const forNight9 = selectNightRecipients([participant()], { night: 9 }, () => log);
    expect(forNight9.recipients).toHaveLength(1);
    const forNight7 = selectNightRecipients([participant()], { night: 7 }, () => log);
    expect(forNight7.recipients).toHaveLength(0);
    expect(forNight7.skipped[0]?.reason).toBe("night-already-sent");
  });

  it("without --tz, includes every cohort (the old ET hardcode is gone)", () => {
    const cohorts = [
      participant({ id: "p-et", email: "et@example.com", timezone: "America/New_York", cityKey: "new-york" }),
      participant({ id: "p-de", email: "de@example.com", timezone: "Europe/Berlin", cityKey: "berlin" }),
      participant({ id: "p-jp", email: "jp@example.com", timezone: "Asia/Tokyo", cityKey: "tokyo" }),
    ];
    const result = selectNightRecipients(cohorts, { night: 9 }, () => []);
    expect(result.recipients).toHaveLength(3);
    expect(result.skipped).toHaveLength(0);
  });

  it("skips participants outside the --tz filter", () => {
    const result = selectNightRecipients(
      [participant({ timezone: "America/Chicago" })],
      { night: 7, timezone: "America/New_York" },
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped).toEqual([
      { email: "friend@example.com", reason: "outside-tz-filter" },
    ]);
  });

  it("keeps participants inside the --tz filter", () => {
    const result = selectNightRecipients(
      [participant({ timezone: "Europe/Berlin", cityKey: "berlin" })],
      { night: 9, timezone: "Europe/Berlin" },
      () => [],
    );
    expect(result.recipients).toHaveLength(1);
  });

  it("skips unsubscribed participants even inside the filter", () => {
    const result = selectNightRecipients(
      [participant({ unsubscribedAt: new Date("2026-12-22T00:00:00Z") })],
      { night: 7 },
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("unsubscribed");
  });

  it("skips QA accounts before any other check", () => {
    const result = selectNightRecipients(
      [participant({ email: "mae-qa2@example.com" })],
      { night: 7 },
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("qa-email");
  });

  it("never resends to a participant whose row for the requested night is already sent", () => {
    const result = selectNightRecipients([participant()], { night: 7 }, () => [sent(6), sent(7)]);
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("night-already-sent");
  });

  it("warns but still includes a participant who already received the next night", () => {
    const result = selectNightRecipients([participant()], { night: 9 }, () => [sent(10)]);
    expect(result.recipients).toHaveLength(1);
    expect(result.nextNightAhead).toHaveLength(1);
    expect(result.nextNightAhead[0]?.email).toBe("friend@example.com");
  });

  it("treats a failure row for the requested night as resendable", () => {
    const failed: SendLogRecord = { ...sent(7), status: "failed" };
    const result = selectNightRecipients([participant()], { night: 7 }, () => [failed]);
    expect(result.recipients).toHaveLength(1);
  });
});
