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
  /** Persist a one-tap skyline correction (spec D5). */
  setParticipantCityKey(id: string, cityKey: string): Promise<void>;

  /**
   * Ensure an auth identity exists for the email and return its id — the
   * key participants rows are keyed on (D2). Supabase cutover maps this
   * to supabase.auth.admin.createUser; locally it inserts the shim row.
   */
  ensureAuthUser(email: string): Promise<string>;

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

  /**
   * Edit one sealed wish's content (Allie's Dec 21 edit window): the row
   * must still be sealed — a burned or kept slip is untouchable, and the
   * immutability trigger (migration 0010) refuses the write once any burn
   * exists for the participant. Encrypted on the same path as saveWish.
   */
  editSealedWish(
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

  /**
   * Seal the jar (spec D4's seal transition): every writing wish flips to
   * sealed in one transaction. After this, saveWish rejects edits and the
   * immutability trigger (migration 0004) guards each row server-side.
   */
  sealWishes(participantId: string): Promise<void>;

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

  /**
   * Ritual meta beyond the wishes themselves: when the jar sealed, which
   * wish the reveal kept, and whether the one-time beginning email went
   * out (spec OD-5's idempotency marker — never a send_log row, so
   * decideCatchUp cannot see it). Nulls when nothing is recorded yet.
   */
  getRitualMeta(
    participantId: string,
  ): Promise<{
    sealedAt: Date | null;
    revealedOrdinal: number | null;
    beginningEmailSentAt: Date | null;
  }>;

  /** Persist ritual meta. Null keys leave the stored value unchanged —
   *  the seal never unseals, the reveal is never un-kept, and the
   *  beginning-email marker is never unstamped. */
  saveRitualMeta(
    participantId: string,
    meta: {
      sealedAt?: string | null;
      revealedOrdinal?: number | null;
      beginningEmailSentAt?: string | null;
    },
  ): Promise<void>;
}

/** The SENDING_ENABLED gate (spec invariant): defaults false. Nothing sends while it is false. */
export function sendingEnabled(): boolean {
  return process.env.SENDING_ENABLED === "true";
}
