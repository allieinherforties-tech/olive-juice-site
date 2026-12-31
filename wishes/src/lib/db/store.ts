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

/**
 * The friend-invite cap (work order OD-8): the most invites one
 * participant can send, for the jar's lifetime. Enforced server-side by
 * the store's insert, never by the route alone.
 */
export const FRIEND_INVITE_CAP = 5;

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
   * With an OD-7 audit entry, the record of the deletion is written in the
   * SAME transaction (to a table outside the cascade), so no commit exists
   * in which a jar vanished unrecorded.
   */
  deleteParticipant(id: string, audit?: DeletionAudit): Promise<boolean>;

  /**
   * Ritual meta beyond the wishes themselves: when the jar sealed, which
   * wish the reveal kept, whether the one-time beginning email went
   * out (spec OD-5's idempotency marker — never a send_log row, so
   * decideCatchUp cannot see it), and whether the keepsake has been
   * opened (Allie's Dec 31 reminder rule — the Night 13 email skips
   * anyone the marker covers). Nulls when nothing is recorded yet.
   */
  getRitualMeta(
    participantId: string,
  ): Promise<{
    sealedAt: Date | null;
    revealedOrdinal: number | null;
    beginningEmailSentAt: Date | null;
    revealViewedAt: Date | null;
  }>;

  /** Persist ritual meta. Null keys leave the stored value unchanged —
   *  the seal never unseals, the reveal is never un-kept, the
   *  beginning-email marker is never unstamped, and the keepsake is
   *  never un-opened. */
  saveRitualMeta(
    participantId: string,
    meta: {
      sealedAt?: string | null;
      revealedOrdinal?: number | null;
      beginningEmailSentAt?: string | null;
      revealViewedAt?: string | null;
    },
  ): Promise<void>;

  /**
   * Record one friend invite (work order OD-8) — atomically against the
   * lifetime cap: resolves "allowed" only when the write landed under
   * FRIEND_INVITE_CAP, "capped" when the participant is already at the
   * cap (nothing is written). The count is the ledger — one row per
   * invite actually sent; the address feeds no sweep and no follow-up.
   */
  recordFriendInvite(
    participantId: string,
    friendEmail: string,
    sentAt: Date,
  ): Promise<{ allowed: boolean }>;
}

/** The SENDING_ENABLED gate (spec invariant): defaults false. Nothing sends while it is false. */
export function sendingEnabled(): boolean {
  return process.env.SENDING_ENABLED === "true";
}

/**
 * The OD-7 deletion wall (D1): the one-tap delete and the destructive
 * preview burn-cap lift exist only where the flag is deliberately set —
 * the staging project only. Fail closed: production has no deletion path
 * at all until a participant-facing flow turns one on.
 */
export function deletionEnabled(): boolean {
  return process.env.DELETE_ENABLED === "1";
}

/**
 * OD-7 D4: the deletion audit, written in the same transaction as the
 * delete it records — the table has no FK to participants (migration
 * 0011), so the record survives the cascade that removes the jar.
 */
export interface DeletionAudit {
  /** Who held the session that fired the delete (equals the deleted id today; kept separate so the next incident is answerable). */
  sessionParticipantId: string;
  /** The host that served the request. */
  host: string;
}
