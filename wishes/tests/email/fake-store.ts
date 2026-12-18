import { randomUUID } from "node:crypto";
import type {
  ParticipantRecord,
  SendLogRecord,
  WishRecord,
  WishStore,
} from "@/lib/db/store";

/**
 * In-memory WishStore for email-engine tests. The Postgres implementation
 * has its own integration tests (tests/db); the engine tests need only
 * honest store semantics: unique (night, participant) send rows and the
 * atomic link claim.
 */

export function fakeParticipant(overrides?: Partial<ParticipantRecord>): ParticipantRecord {
  return {
    id: "p-1",
    email: "friend@example.com",
    firstName: null,
    timezone: "America/New_York",
    cityKey: "us-nyc",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    unsubscribedAt: null,
    ...overrides,
  };
}

export class FakeWishStore implements WishStore {
  participants = new Map<string, ParticipantRecord>();
  sendLog: SendLogRecord[] = [];
  linkUsedAt = new Map<string, Date>();

  async upsertParticipant(p: {
    id: string;
    email: string;
    firstName: string | null;
    timezone: string;
    cityKey: string;
  }): Promise<ParticipantRecord> {
    const existing = this.participants.get(p.id);
    const record: ParticipantRecord = {
      ...p,
      createdAt: existing?.createdAt ?? new Date(),
      unsubscribedAt: existing?.unsubscribedAt ?? null,
    };
    this.participants.set(p.id, record);
    return record;
  }

  async getParticipant(id: string): Promise<ParticipantRecord | null> {
    return this.participants.get(id) ?? null;
  }

  async getParticipantByEmail(email: string): Promise<ParticipantRecord | null> {
    const lower = email.toLowerCase();
    for (const p of this.participants.values()) {
      if (p.email.toLowerCase() === lower) return p;
    }
    return null;
  }

  async setParticipantCityKey(id: string, cityKey: string): Promise<void> {
    const p = this.participants.get(id);
    if (p) this.participants.set(id, { ...p, cityKey });
  }

  async ensureAuthUser(email: string): Promise<string> {
    // Locally, identity rows come only from tests seeding auth.users; the
    // signup path creates one on demand, same contract as Postgres.
    const lower = email.toLowerCase();
    for (const [id, p] of this.participants) {
      if (p.email.toLowerCase() === lower) return id;
    }
    const id = `auth-${randomUUID()}`;
    return id;
  }

  async listParticipants(): Promise<ParticipantRecord[]> {
    return [...this.participants.values()];
  }

  async setUnsubscribedAt(id: string, at: Date | null): Promise<void> {
    const p = this.participants.get(id);
    if (p) p.unsubscribedAt = at;
  }

  async saveWish(): Promise<WishRecord> {
    throw new Error("saveWish is not part of email-engine tests");
  }

  async getWishes(): Promise<WishRecord[]> {
    return [];
  }

  async burnWish(): Promise<WishRecord> {
    throw new Error("burnWish is not part of email-engine tests");
  }

  async sealWishes(): Promise<void> {
    throw new Error("sealWishes is not part of email-engine tests");
  }

  async logSend(entry: SendLogRecord): Promise<void> {
    const found = this.sendLog.findIndex(
      (e) => e.participantId === entry.participantId && e.night === entry.night,
    );
    if (found >= 0) this.sendLog[found] = entry;
    else this.sendLog.push(entry);
  }

  async getSendLog(participantId: string): Promise<SendLogRecord[]> {
    return this.sendLog
      .filter((e) => e.participantId === participantId)
      .sort((a, b) => a.night - b.night);
  }

  async markDeepLinkUsed(
    participantId: string,
    night: number,
    usedAt: Date,
  ): Promise<boolean> {
    const key = `${participantId}:${night}`;
    if (this.linkUsedAt.has(key)) return false;
    this.linkUsedAt.set(key, usedAt);
    return true;
  }

  async deleteParticipant(): Promise<boolean> {
    throw new Error("deleteParticipant is not part of email-engine tests");
  }

  ritualMeta = new Map<string, { sealedAt: Date | null; revealedOrdinal: number | null }>();

  async getRitualMeta(participantId: string): Promise<{
    sealedAt: Date | null;
    revealedOrdinal: number | null;
  }> {
    return this.ritualMeta.get(participantId) ?? {
      sealedAt: null,
      revealedOrdinal: null,
    };
  }

  async saveRitualMeta(
    participantId: string,
    meta: { sealedAt?: string | null; revealedOrdinal?: number | null },
  ): Promise<void> {
    const current = this.ritualMeta.get(participantId) ?? {
      sealedAt: null,
      revealedOrdinal: null,
    };
    this.ritualMeta.set(participantId, {
      sealedAt:
        meta.sealedAt !== undefined
          ? meta.sealedAt
            ? new Date(meta.sealedAt)
            : current.sealedAt
          : current.sealedAt,
      revealedOrdinal:
        meta.revealedOrdinal !== undefined
          ? meta.revealedOrdinal
          : current.revealedOrdinal,
    });
  }
}
