import { randomUUID } from "node:crypto";
import { Client, Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/lib/db/migrate";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import type { WishStore } from "@/lib/db/store";

/**
 * OD-7 D4 against real Postgres: the deletion audit row is written in the
 * same transaction as the delete it records, and SURVIVES the cascade
 * that removes the participant, their wishes, and their history — the
 * record of the jar outlives the jar. Requires TEST_DATABASE_URL (CI
 * provides one; locally: `scripts/dev-postgres.sh`).
 */

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/wishes_test";

let admin: Pool;
let store: WishStore;
let auditReader: Client;

beforeAll(async () => {
  await runMigrations(DATABASE_URL);
  admin = new Pool({ connectionString: DATABASE_URL });
  store = new PostgresWishStore(DATABASE_URL);
  // A dedicated client in the role the app's RLS never grants — the audit
  // trail is invisible to participants by policy (migration 0011).
  auditReader = new Client({ connectionString: DATABASE_URL });
  await auditReader.connect();
});

afterAll(async () => {
  await admin.end();
  await auditReader.end();
  await (store as PostgresWishStore).close();
});

beforeEach(async () => {
  await admin.query("delete from deletion_audit");
  await admin.query("delete from send_log");
  await admin.query("delete from wishes");
  await admin.query("delete from participants");
  await admin.query("delete from auth.users");
});

async function seedParticipant(): Promise<string> {
  const id = randomUUID();
  await admin.query("insert into auth.users (id, email) values ($1, $2)", [
    id,
    `${id}@example.com`,
  ]);
  await store.upsertParticipant({
    id,
    email: `${id}@example.com`,
    firstName: "Allie",
    timezone: "America/New_York",
    cityKey: "big-sky",
  });
  await store.saveWish(id, 1, "a jar that can answer for itself");
  await store.sealWishes(id);
  await store.logSend({
    night: 1,
    participantId: id,
    sentAt: new Date(),
    status: "sent",
  });
  return id;
}

async function auditRows(participantId: string) {
  const result = await auditReader.query(
    "select participant_id, session_participant_id, host, deleted_at from deletion_audit where participant_id = $1",
    [participantId],
  );
  return result.rows;
}

describe("the deletion audit (OD-7 D4)", () => {
  it("the audit row survives the cascade with the right fields", async () => {
    const id = await seedParticipant();
    const before = new Date();

    const deleted = await store.deleteParticipant(id, {
      sessionParticipantId: id,
      host: "13-wishes-staging.vercel.app",
    });
    expect(deleted).toBe(true);

    // The jar is gone — participant, wishes, and send history cascaded.
    const remaining = await admin.query(
      "select (select count(*) from participants where id = $1) as participants, (select count(*) from wishes where participant_id = $1) as wishes, (select count(*) from send_log where participant_id = $1) as sends",
      [id],
    );
    expect(remaining.rows[0]).toEqual({
      participants: "0",
      wishes: "0",
      sends: "0",
    });

    // The record of it is not.
    const rows = await auditRows(id);
    expect(rows).toHaveLength(1);
    expect(rows[0].participant_id).toBe(id);
    expect(rows[0].session_participant_id).toBe(id);
    expect(rows[0].host).toBe("13-wishes-staging.vercel.app");
    expect(new Date(rows[0].deleted_at).getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
  });

  it("records who held the session, separately from whose jar burned", async () => {
    const id = await seedParticipant();
    const stranger = randomUUID();

    await store.deleteParticipant(id, {
      sessionParticipantId: stranger,
      host: "wishes.olivejuice.digital",
    });

    const rows = await auditRows(id);
    expect(rows).toHaveLength(1);
    expect(rows[0].session_participant_id).toBe(stranger);
  });

  it("no audit entry, no audit row — the delete is still complete", async () => {
    const id = await seedParticipant();
    await expect(store.deleteParticipant(id)).resolves.toBe(true);
    expect(await auditRows(id)).toHaveLength(0);
  });
});
