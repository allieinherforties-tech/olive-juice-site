import { describe, expect, it } from "vitest";
import type { ParticipantRecord, SendLogRecord } from "@/lib/db/store";
import {
  ET_TIMEZONE,
  NIGHT,
  isQaEmail,
  selectNight7Recipients,
} from "../../scripts/send-night7";

function participant(overrides: Partial<ParticipantRecord> = {}): ParticipantRecord {
  return {
    id: "p-1",
    email: "friend@example.com",
    firstName: "Friend",
    timezone: ET_TIMEZONE,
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

describe("selectNight7Recipients", () => {
  it("selects an ET participant with no night-7 history", () => {
    const result = selectNight7Recipients([participant()], () => [sent(6)]);
    expect(result.recipients).toHaveLength(1);
    expect(result.night8Ahead).toHaveLength(0);
  });

  it("skips participants outside the ET cohort", () => {
    const result = selectNight7Recipients(
      [participant({ timezone: "America/Chicago" })],
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped).toEqual([
      { email: "friend@example.com", reason: "outside-et-cohort" },
    ]);
  });

  it("skips unsubscribed participants even in ET", () => {
    const result = selectNight7Recipients(
      [participant({ unsubscribedAt: new Date("2026-12-22T00:00:00Z") })],
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("unsubscribed");
  });

  it("skips QA accounts before any other check", () => {
    const result = selectNight7Recipients(
      [participant({ email: "mae-qa2@example.com" })],
      () => [],
    );
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("qa-email");
  });

  it("never resends to a participant whose night-7 row is already sent", () => {
    const result = selectNight7Recipients([participant()], () => [sent(6), sent(NIGHT)]);
    expect(result.recipients).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("night-7-already-sent");
  });

  it("warns but still includes a participant who already received night 8", () => {
    const result = selectNight7Recipients([participant()], () => [sent(NIGHT + 1)]);
    expect(result.recipients).toHaveLength(1);
    expect(result.night8Ahead).toHaveLength(1);
    expect(result.night8Ahead[0]?.email).toBe("friend@example.com");
  });

  it("treats a night-7 failure row as resendable", () => {
    const failed: SendLogRecord = { ...sent(NIGHT), status: "failed" };
    const result = selectNight7Recipients([participant()], () => [failed]);
    expect(result.recipients).toHaveLength(1);
  });
});
