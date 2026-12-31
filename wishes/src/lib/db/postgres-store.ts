import { Pool } from "pg";
import { decryptWishContent, encryptWishContent } from "./encryption";
import { FRIEND_INVITE_CAP } from "./store";
import type {
  DeletionAudit,
  ParticipantRecord,
  SendLogRecord,
  WishRecord,
  WishStatus,
  WishStore,
} from "./store";

/**
 * Postgres implementation of WishStore — the Supabase adapter from the
 * spec's risk plan. Supabase Postgres and local Postgres speak the same
 * SQL (the auth shim in migration 0002 covers the local case), so this one
 * implementation serves both; cutover is a DATABASE_URL env change.
 */

const STATUSES: WishStatus[] = ["writing", "sealed", "burned", "kept"];

export class PostgresWishStore implements WishStore {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString, max: 5 });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async upsertParticipant(participant: {
    id: string;
    email: string;
    firstName: string | null;
    timezone: string;
    cityKey: string;
  }): Promise<ParticipantRecord> {
    const result = await this.pool.query<{
      id: string;
      email: string;
      first_name: string | null;
      timezone: string;
      city_key: string;
      unsubscribed_at: Date | null;
      created_at: Date;
    }>(
      `insert into participants (id, email, first_name, timezone, city_key)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set
         email = excluded.email,
         first_name = excluded.first_name,
         timezone = excluded.timezone,
         city_key = excluded.city_key
       returning *`,
      [
        participant.id,
        participant.email,
        participant.firstName,
        participant.timezone,
        participant.cityKey,
      ],
    );
    return toParticipant(result.rows[0]);
  }

  async getParticipant(id: string): Promise<ParticipantRecord | null> {
    const result = await this.pool.query<ParticipantRow>(
      "select * from participants where id = $1",
      [id],
    );
    return result.rows[0] ? toParticipant(result.rows[0]) : null;
  }

  async listParticipants(): Promise<ParticipantRecord[]> {
    const result = await this.pool.query<ParticipantRow>(
      "select * from participants order by created_at",
    );
    return result.rows.map(toParticipant);
  }

  async getParticipantByEmail(email: string): Promise<ParticipantRecord | null> {
    const result = await this.pool.query<ParticipantRow>(
      "select * from participants where lower(email) = lower($1)",
      [email],
    );
    return result.rows[0] ? toParticipant(result.rows[0]) : null;
  }

  async setParticipantCityKey(id: string, cityKey: string): Promise<void> {
    await this.pool.query("update participants set city_key = $2 where id = $1", [
      id,
      cityKey,
    ]);
  }

  async ensureAuthUser(email: string): Promise<string> {
    // Select-first: the local shim's auth.users predates the unique-email
    // index for pre-existing rows, so a bare insert-or-get can mint a
    // duplicate identity and trip the participants unique-email
    // constraint. Supabase's own auth.users is unique on email already.
    const existing = await this.pool.query<{ id: string }>(
      "select id from auth.users where lower(email) = lower($1)",
      [email],
    );
    if (existing.rows[0]) return existing.rows[0].id;
    // Explicit id: Supabase's real auth.users has no default on it (GoTrue
    // mints the uuid), so an insert without one fails there with 23502 —
    // the local shim's gen_random_uuid() default hides exactly that.
    const inserted = await this.pool.query<{ id: string }>(
      `insert into auth.users (id, email)
       values (gen_random_uuid(), $1)
       on conflict do nothing
       returning id`,
      [email],
    );
    if (inserted.rows[0]) return inserted.rows[0].id;
    const raced = await this.pool.query<{ id: string }>(
      "select id from auth.users where lower(email) = lower($1)",
      [email],
    );
    if (!raced.rows[0]) {
      throw new Error(`auth user for ${email} could not be created or found`);
    }
    return raced.rows[0].id;
  }

  async setUnsubscribedAt(id: string, at: Date | null): Promise<void> {
    await this.pool.query(
      "update participants set unsubscribed_at = $2 where id = $1",
      [id, at],
    );
  }

  async saveWish(
    participantId: string,
    ordinal: number,
    content: string,
  ): Promise<WishRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const existing = await client.query<{ status: WishStatus }>(
        "select status from wishes where participant_id = $1 and ordinal = $2 for update",
        [participantId, ordinal],
      );
      if (existing.rows[0] && existing.rows[0].status !== "writing") {
        throw new SealedWishError(ordinal, existing.rows[0].status);
      }
      const inserted = await client.query<WishRow>(
        `insert into wishes (participant_id, ordinal, content_encrypted, status)
         values ($1, $2, $3, 'writing')
         on conflict (participant_id, ordinal) do update set
           content_encrypted = excluded.content_encrypted,
           updated_at = now()
         returning *`,
        [participantId, ordinal, encryptWishContent(content)],
      );
      await client.query("commit");
      return toWish(inserted.rows[0]);
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async getWishes(participantId: string): Promise<WishRecord[]> {
    const result = await this.pool.query<WishRow>(
      "select * from wishes where participant_id = $1 order by ordinal",
      [participantId],
    );
    return result.rows.map(toWish);
  }

  async sealWishes(participantId: string): Promise<void> {
    // writing → sealed is the one transition the immutability trigger
    // (migration 0004) grants a writing wish; after this commit saveWish
    // rejects further edits and only the burn can touch the row.
    await this.pool.query(
      "update wishes set status = 'sealed', updated_at = now() where participant_id = $1 and status = 'writing'",
      [participantId],
    );
  }

  async editSealedWish(
    participantId: string,
    ordinal: number,
    content: string,
  ): Promise<WishRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const existing = await client.query<{ status: WishStatus }>(
        "select status from wishes where participant_id = $1 and ordinal = $2 for update",
        [participantId, ordinal],
      );
      // Only a still-sealed slip is editable: a burned slip's text no
      // longer exists, and a kept slip belongs to the reveal. The trigger
      // (migration 0010) additionally closes the window once ANY burn
      // exists for the participant — this status check is the store-level
      // seat belt, not the enforcement.
      const status = existing.rows[0]?.status;
      if (!status) {
        throw new Error(`wish ${ordinal} does not exist for this participant`);
      }
      if (status !== "sealed") {
        throw new SealedWishError(ordinal, status);
      }
      const updated = await client.query<WishRow>(
        `update wishes
         set content_encrypted = $3, updated_at = now()
         where participant_id = $1 and ordinal = $2
         returning *`,
        [participantId, ordinal, encryptWishContent(content)],
      );
      await client.query("commit");
      return toWish(updated.rows[0]);
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async burnWish(participantId: string, ordinal: number): Promise<WishRecord> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      // One statement, one transaction: the row flips to burned and its
      // content is nulled together — after commit, the text no longer
      // exists server-side.
      const result = await client.query<WishRow>(
        `update wishes
         set status = 'burned',
             content_encrypted = null,
             burned_at = now(),
             updated_at = now()
         where participant_id = $1 and ordinal = $2
           and status in ('writing', 'sealed')
         returning *`,
        [participantId, ordinal],
      );
      if (!result.rows[0]) {
        const current = await client.query<{ status: WishStatus }>(
          "select status from wishes where participant_id = $1 and ordinal = $2",
          [participantId, ordinal],
        );
        const status = current.rows[0]?.status ?? "missing";
        await client.query("rollback");
        throw new BurnError(ordinal, status);
      }
      await client.query("commit");
      return toWish(result.rows[0]);
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async logSend(entry: SendLogRecord): Promise<void> {
    await this.pool.query(
      `insert into send_log (night, participant_id, sent_at, status)
       values ($1, $2, $3, $4)
       on conflict (night, participant_id) do update set
         sent_at = excluded.sent_at,
         status = excluded.status`,
      [entry.night, entry.participantId, entry.sentAt, entry.status],
    );
  }

  async getSendLog(participantId: string): Promise<SendLogRecord[]> {
    const result = await this.pool.query<SendLogRow>(
      "select night, participant_id, sent_at, status from send_log where participant_id = $1 order by night",
      [participantId],
    );
    return result.rows.map((row) => ({
      night: row.night,
      participantId: row.participant_id,
      sentAt: new Date(row.sent_at),
      status: row.status,
    }));
  }

  async markDeepLinkUsed(
    participantId: string,
    night: number,
    usedAt: Date,
  ): Promise<boolean> {
    const result = await this.pool.query(
      "update send_log set link_used_at = $3 where participant_id = $1 and night = $2 and link_used_at is null",
      [participantId, night, usedAt],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async deleteParticipant(id: string, audit?: DeletionAudit): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      // OD-7 D4: the audit record rides the SAME transaction — no commit
      // exists in which a jar vanished unrecorded. The table has no FK to
      // participants (migration 0011), so the cascade that removes the
      // jar never removes the record of it.
      if (audit) {
        await client.query(
          "insert into deletion_audit (participant_id, session_participant_id, host) values ($1, $2, $3)",
          [id, audit.sessionParticipantId, audit.host],
        );
      }
      // wishes, ritual_state, and send_log cascade from participants, so
      // one delete removes every trace in one transaction.
      const result = await client.query(
        "delete from participants where id = $1",
        [id],
      );
      await client.query("commit");
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async getRitualMeta(
    participantId: string,
  ): Promise<{
    sealedAt: Date | null;
    revealedOrdinal: number | null;
    beginningEmailSentAt: Date | null;
    revealViewedAt: Date | null;
  }> {
    const result = await this.pool.query<{
      sealed_at: Date | null;
      revealed_ordinal: number | null;
      beginning_email_sent_at: Date | null;
      reveal_viewed_at: Date | null;
    }>(
      "select sealed_at, revealed_ordinal, beginning_email_sent_at, reveal_viewed_at from ritual_state where participant_id = $1",
      [participantId],
    );
    const row = result.rows[0];
    return {
      sealedAt: row?.sealed_at ? new Date(row.sealed_at) : null,
      revealedOrdinal: row?.revealed_ordinal ?? null,
      beginningEmailSentAt: row?.beginning_email_sent_at
        ? new Date(row.beginning_email_sent_at)
        : null,
      revealViewedAt: row?.reveal_viewed_at
        ? new Date(row.reveal_viewed_at)
        : null,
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
    // Null keys keep the stored value: the seal never unseals, the
    // revealed wish is never un-kept, the beginning-email marker is
    // never unstamped, and the keepsake is never un-opened — there is
    // no clear path for any of the four.
    await this.pool.query(
      `insert into ritual_state (participant_id, sealed_at, revealed_ordinal, beginning_email_sent_at, reveal_viewed_at)
       values ($1, $2::timestamptz, $3::smallint, $4::timestamptz, $5::timestamptz)
       on conflict (participant_id) do update set
         sealed_at = coalesce(excluded.sealed_at, ritual_state.sealed_at),
         revealed_ordinal = coalesce(
           excluded.revealed_ordinal, ritual_state.revealed_ordinal),
         beginning_email_sent_at = coalesce(
           excluded.beginning_email_sent_at, ritual_state.beginning_email_sent_at),
         reveal_viewed_at = coalesce(
           excluded.reveal_viewed_at, ritual_state.reveal_viewed_at),
         updated_at = now()`,
      [
        participantId,
        meta.sealedAt ?? null,
        meta.revealedOrdinal ?? null,
        meta.beginningEmailSentAt ?? null,
        meta.revealViewedAt ?? null,
      ],
    );
  }

  async recordFriendInvite(
    participantId: string,
    friendEmail: string,
    sentAt: Date,
  ): Promise<{ allowed: boolean }> {
    // The cap lives in the INSERT, not around it: count and write race
    // only against themselves here, so a burst of concurrent requests
    // can never push a participant past FRIEND_INVITE_CAP — one row per
    // invite that actually went out.
    const result = await this.pool.query(
      `insert into friend_invites (participant_id, friend_email, sent_at)
       select $1, $2, $3
       where (
         select count(*) from friend_invites
         where participant_id = $1
       ) < $4`,
      [participantId, friendEmail, sentAt, FRIEND_INVITE_CAP],
    );
    return { allowed: (result.rowCount ?? 0) > 0 };
  }
}

export class SealedWishError extends Error {
  constructor(
    public readonly ordinal: number,
    public readonly status: WishStatus,
  ) {
    super(`wish ${ordinal} is ${status} and can no longer be edited`);
    this.name = "SealedWishError";
  }
}

export class BurnError extends Error {
  constructor(
    public readonly ordinal: number,
    public readonly status: string,
  ) {
    super(`wish ${ordinal} cannot be burned from status ${status}`);
    this.name = "BurnError";
  }
}

interface ParticipantRow {
  id: string;
  email: string;
  first_name: string | null;
  timezone: string;
  city_key: string;
  unsubscribed_at: Date | null;
  created_at: Date;
}

interface WishRow {
  ordinal: number;
  content_encrypted: string | null;
  status: string;
  burned_at: Date | null;
}

interface SendLogRow {
  night: number;
  participant_id: string;
  sent_at: Date;
  status: SendLogRecord["status"];
}

function toParticipant(row: ParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    timezone: row.timezone,
    cityKey: row.city_key,
    createdAt: new Date(row.created_at),
    unsubscribedAt: row.unsubscribed_at ? new Date(row.unsubscribed_at) : null,
  };
}

function toWish(row: WishRow): WishRecord {
  const status = STATUSES.find((s) => s === row.status);
  if (!status) {
    throw new Error(`unknown wish status ${row.status}`);
  }
  return {
    ordinal: row.ordinal,
    content:
      row.content_encrypted === null
        ? null
        : decryptWishContent(row.content_encrypted),
    status,
    burnedAt: row.burned_at ? new Date(row.burned_at) : null,
  };
}
