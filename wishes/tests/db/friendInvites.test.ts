import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/lib/db/migrate";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import { FRIEND_INVITE_CAP } from "@/lib/db/store";
import type { WishStore } from "@/lib/db/store";

/**
 * The friend-invite ledger's integration tests (work order OD-8): the
 * lifetime cap is enforced by the INSERT itself — count and write in one
 * statement — so even concurrent bursts cannot push a participant past
 * FRIEND_INVITE_CAP. Requires the same local/CI Postgres as store.test.
 */

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/wishes_test";

let admin: Pool;
let store: WishStore;

beforeAll(async () => {
  await runMigrations(DATABASE_URL);
  admin = new Pool({ connectionString: DATABASE_URL });
  store = new PostgresWishStore(DATABASE_URL);
});

afterAll(async () => {
  await admin.end();
  await (store as PostgresWishStore).close();
});

beforeEach(async () => {
  await admin.query("delete from friend_invites");
  await admin.query("delete from wishes");
  await admin.query("delete from participants");
  await admin.query("delete from auth.users");
});

async function seedParticipant(email: string): Promise<string> {
  const id = randomUUID();
  await admin.query("insert into auth.users (id, email) values ($1, $2)", [
    id,
    email,
  ]);
  await store.upsertParticipant({
    id,
    email,
    firstName: null,
    timezone: "America/New_York",
    cityKey: "us-nyc",
  });
  return id;
}

describe("friend-invite ledger (OD-8)", () => {
  it("records invites up to the cap and refuses past it", async () => {
    const a = await seedParticipant("a@example.com");
    for (let i = 0; i < FRIEND_INVITE_CAP; i += 1) {
      const result = await store.recordFriendInvite(
        a,
        `friend-${i}@example.com`,
        new Date(),
      );
      expect(result.allowed).toBe(true);
    }
    // The cap refuses before writing: the ledger stays at five rows.
    const over = await store.recordFriendInvite(
      a,
      "friend-6@example.com",
      new Date(),
    );
    expect(over.allowed).toBe(false);
    const count = await admin.query<{ count: string }>(
      "select count(*) from friend_invites where participant_id = $1",
      [a],
    );
    expect(Number(count.rows[0].count)).toBe(FRIEND_INVITE_CAP);
  });

  it("holds the cap concurrently — a burst cannot exceed FRIEND_INVITE_CAP", async () => {
    const a = await seedParticipant("concurrent@example.com");
    // Ten racing inserts against a cap of five: exactly five win, and
    // the ledger records exactly the invites that were allowed through.
    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        store.recordFriendInvite(a, `burst-${i}@example.com`, new Date()),
      ),
    );
    const allowed = attempts.filter((r) => r.allowed).length;
    expect(allowed).toBe(FRIEND_INVITE_CAP);
    const count = await admin.query<{ count: string }>(
      "select count(*) from friend_invites where participant_id = $1",
      [a],
    );
    expect(Number(count.rows[0].count)).toBe(FRIEND_INVITE_CAP);
  });

  it("caps per participant — another jar's ledger is its own", async () => {
    const a = await seedParticipant("a@example.com");
    const b = await seedParticipant("b@example.com");
    for (let i = 0; i < FRIEND_INVITE_CAP; i += 1) {
      await store.recordFriendInvite(a, `a-${i}@example.com`, new Date());
    }
    const bResult = await store.recordFriendInvite(
      b,
      "b-friend@example.com",
      new Date(),
    );
    expect(bResult.allowed).toBe(true);
  });

  it("removes the ledger with the participant — deletion stays complete", async () => {
    const a = await seedParticipant("doomed@example.com");
    await store.recordFriendInvite(a, "friend@example.com", new Date());
    await store.deleteParticipant(a);
    const rows = await admin.query(
      "select * from friend_invites where participant_id = $1",
      [a],
    );
    expect(rows.rowCount).toBe(0);
  });
});
