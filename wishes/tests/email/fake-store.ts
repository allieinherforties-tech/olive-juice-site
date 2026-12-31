import { randomUUID } from "node:crypto";
import type {
  ParticipantRecord,
  SendLogRecord,
  WishRecord,
  WishStore,
} from "@/lib/db/store";
import { FRIEND_INVITE_CAP } from "@/lib/db/store";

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

  /**
   * Minimal but honest wish semantics: the beginning-email tests need to
   * seal a list and burn out of it (the short-list case), so the fake
   * mirrors the store's real shape — content lives until the burn.
   */
  wishes = new Map<string, WishRecord[]>();

  async saveWish(
    participantId: string,
    ordinal: number,
    content: string,
  ): Promise<WishRecord> {
    const list = this.wishes.get(participantId) ?? [];
    const record: WishRecord = {
      ordinal,
      content,
      status: "writing",
      burnedAt: null,
    };
    const i = list.findIndex((w) => w.ordinal === ordinal);
    if (i >= 0) list[i] = record;
    else list.push(record);
    this.wishes.set(participantId, list);
    return record;
  }

  async getWishes(participantId: string): Promise<WishRecord[]> {
    return [...(this.wishes.get(participantId) ?? [])].sort(
      (a, b) => a.ordinal - b.ordinal,
    );
  }

  async burnWish(
    participantId: string,
    ordinal: number,
  ): Promise<WishRecord> {
    const list = this.wishes.get(participantId) ?? [];
    const i = list.findIndex((w) => w.ordinal === ordinal);
    if (i < 0 || list[i].status === "burned") {
      throw new Error(`wish ${ordinal} cannot burn from the fake store`);
    }
    // One transaction in Postgres: burned and content-less together.
    list[i] = { ...list[i], status: "burned", content: null, burnedAt: new Date() };
    return list[i];
  }

  async sealWishes(participantId: string): Promise<void> {
    const list = this.wishes.get(participantId) ?? [];
    this.wishes.set(
      participantId,
      list.map((w) =>
        w.status === "writing" ? { ...w, status: "sealed" as const } : w,
      ),
    );
  }

  async editSealedWish(
    participantId: string,
    ordinal: number,
    content: string,
  ): Promise<WishRecord> {
    const list = this.wishes.get(participantId) ?? [];
    const i = list.findIndex((w) => w.ordinal === ordinal);
    if (i < 0 || list[i].status !== "sealed") {
      throw new Error(`wish ${ordinal} is not sealed and cannot be edited`);
    }
    list[i] = { ...list[i], content };
    return list[i];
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

  /** Same cap semantics as Postgres: the count gates the write. */
  friendInvites: Array<{ participantId: string; friendEmail: string }> = [];

  async recordFriendInvite(
    participantId: string,
    friendEmail: string,
    sentAt: Date,
  ): Promise<{ allowed: boolean }> {
    // The timestamp is part of the seam; the fake's ledger tracks only
    // what the cap needs (the count per participant).
    void sentAt;
    const count = this.friendInvites.filter(
      (i) => i.participantId === participantId,
    ).length;
    if (count >= FRIEND_INVITE_CAP) return { allowed: false };
    this.friendInvites.push({ participantId, friendEmail });
    return { allowed: true };
  }

  ritualMeta = new Map<
    string,
    {
      sealedAt: Date | null;
      revealedOrdinal: number | null;
      beginningEmailSentAt: Date | null;
      revealViewedAt: Date | null;
    }
  >();

  async getRitualMeta(participantId: string): Promise<{
    sealedAt: Date | null;
    revealedOrdinal: number | null;
    beginningEmailSentAt: Date | null;
    revealViewedAt: Date | null;
  }> {
    return this.ritualMeta.get(participantId) ?? {
      sealedAt: null,
      revealedOrdinal: null,
      beginningEmailSentAt: null,
      revealViewedAt: null,
    };
  }

  async saveRitualMeta(
    participantId: string,
    meta: {
      sealedAt?: string | null;
      revealedOrdinal?: number | null;
      beginningEmailSentAt?: string | null;
      revealViewedAt?: string | null;
    },
  ): Promise<void> {
    const current = this.ritualMeta.get(participantId) ?? {
      sealedAt: null,
      revealedOrdinal: null,
      beginningEmailSentAt: null,
      revealViewedAt: null,
    };
    // Same coalesce contract as Postgres: null keys keep the stored value
    // (the seal never unseals, the markers are never unstamped).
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
      beginningEmailSentAt:
        meta.beginningEmailSentAt !== undefined
          ? meta.beginningEmailSentAt
            ? new Date(meta.beginningEmailSentAt)
            : current.beginningEmailSentAt
          : current.beginningEmailSentAt,
      revealViewedAt:
        meta.revealViewedAt !== undefined
          ? meta.revealViewedAt
            ? new Date(meta.revealViewedAt)
            : current.revealViewedAt
          : current.revealViewedAt,
    });
  }
}
