/**
 * The data-layer seam (spec D2): everything the ritual app does to stored
 * data, expressed without naming a database. A Postgres implementation
 * (works against local Postgres and Supabase Postgres alike) lives in
 * store.ts; cutover to a different backend is a new implementation here,
 * config-only everywhere else.
 */

export type WishStatus = "writing" | "sealed" | "burned" | "kept";

export interface ParticipantRecord {
  id: string;
  email: string;
  firstName: string | null;
  timezone: string;
  cityKey: string;
  createdAt: Date;
  /** Set when the participant stops the nightly emails; wishes are untouched. */
  unsubscribedAt: Date | null;
}

export interface WishRecord {
  ordinal: number;
  /** Decrypted content; null once burned — burned content ceases to exist. */
  content: string | null;
  status: WishStatus;
  burnedAt: Date | null;
}

export interface SendLogRecord {
  night: number;
  participantId: string;
  sentAt: Date;
  status: "sent" | "failed" | "skipped" | "unsubscribed";
}

export interface WishStore {
  /** Create or update the participant row keyed by the auth id. */
  upsertParticipant(participant: {
    id: string;
    email: string;
    firstName: string | null;
    timezone: string;
    cityKey: string;
  }): Promise<ParticipantRecord>;

  getParticipant(id: string): Promise<ParticipantRecord | null>;

  /** Lookup by email — the magic-link fallback screen's send path. */
  getParticipantByEmail(email: string): Promise<ParticipantRecord | null>;

  /** Every participant — the nightly cron's enumeration (spec D6). */
  listParticipants(): Promise<ParticipantRecord[]>;

  /**
   * Pause or resume the nightly emails. Wishes, stars, and send history
   * are untouched — unsubscribe stops the bell, nothing else.
   */
  setUnsubscribedAt(id: string, at: Date | null): Promise<void>;

  /** Write one wish (ordinal 1–13). Throws if the wish is already sealed. */
  saveWish(
    participantId: string,
    ordinal: number,
    content: string,
  ): Promise<WishRecord>;

  getWishes(participantId: string): Promise<WishRecord[]>;

  /**
   * The burn: status → burned and content → null in ONE transaction.
   * After this resolves, no code path — not even the service role — can
   * read the burned text back, because the column is nulled and the
   * immutability trigger (migration 0004) blocks any further update.
   */
  burnWish(participantId: string, ordinal: number): Promise<WishRecord>;

  logSend(entry: SendLogRecord): Promise<void>;

  getSendLog(participantId: string): Promise<SendLogRecord[]>;

  /**
   * Claim a night's deep link for single use (spec D6): sets link_used_at
   * only when it is still null, atomically. Resolves true when this call
   * won the claim; false means the link was already used.
   */
  markDeepLinkUsed(
    participantId: string,
    night: number,
    usedAt: Date,
  ): Promise<boolean>;

  /**
   * Delete everything about a participant — wishes, send-log entries, the
   * participant row — in one transaction. Resolves true if any row existed.
   */
  deleteParticipant(id: string): Promise<boolean>;
}

/** The SENDING_ENABLED gate (spec invariant): defaults false. Nothing sends while it is false. */
export function sendingEnabled(): boolean {
  return process.env.SENDING_ENABLED === "true";
}
