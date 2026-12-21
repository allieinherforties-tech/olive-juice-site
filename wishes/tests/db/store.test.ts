import { randomUUID } from "node:crypto";
import { Client, Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/lib/db/migrate";
import {
  BurnError,
  PostgresWishStore,
  SealedWishError,
} from "@/lib/db/postgres-store";
import type { WishStore } from "@/lib/db/store";

/**
 * Data-layer integration tests (spec D2): RLS cross-participant denial,
 * burn+null atomicity, deletion completeness, sealed-wish rejection.
 *
 * Requires a local Postgres reachable at TEST_DATABASE_URL (CI provides
 * one as a service container; locally: `scripts/dev-postgres.sh`).
 * RLS is exercised through real connections as the `anon`/`authenticated`
 * roles with a GUC-backed auth.uid(), exactly as Supabase does it.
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
  // Order matters: children first, then identities.
  await admin.query("delete from send_log");
  await admin.query("delete from wishes");
  await admin.query("delete from participants");
  await admin.query("delete from auth.users");
});

/** Two distinct participant identities, each backed by an auth.users row. */
async function seedParticipants(): Promise<[string, string]> {
  const a = randomUUID();
  const b = randomUUID();
  await admin.query("insert into auth.users (id, email) values ($1, $2)", [
    a,
    "a@example.com",
  ]);
  await admin.query("insert into auth.users (id, email) values ($1, $2)", [
    b,
    "b@example.com",
  ]);
  await store.upsertParticipant({
    id: a,
    email: "a@example.com",
    firstName: "A",
    timezone: "America/New_York",
    cityKey: "us-nyc",
  });
  await store.upsertParticipant({
    id: b,
    email: "b@example.com",
    firstName: null,
    timezone: "America/Los_Angeles",
    cityKey: "us-lax",
  });
  return [a, b];
}

describe("encryption at rest", () => {
  it("stores wish content as ciphertext, decryptable only through the store", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "a quiet year with fewer notifications");
    const row = await admin.query<{ content_encrypted: string | null }>(
      "select content_encrypted from wishes where participant_id = $1 and ordinal = 1",
      [a],
    );
    const stored = row.rows[0].content_encrypted;
    expect(stored).toBeTruthy();
    expect(stored).not.toContain("quiet year");
    const wishes = await store.getWishes(a);
    expect(wishes[0].content).toBe("a quiet year with fewer notifications");
  });
});

describe("burn transaction", () => {
  it("flips status to burned and nulls content in one transaction", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 2, "snow on the first morning");
    const burned = await store.burnWish(a, 2);
    expect(burned.status).toBe("burned");
    expect(burned.content).toBeNull();
    expect(burned.burnedAt).toBeInstanceOf(Date);
    // The column itself is null server-side: no path can retrieve the text.
    const row = await admin.query<{ content_encrypted: string | null }>(
      "select content_encrypted from wishes where participant_id = $1 and ordinal = 2",
      [a],
    );
    expect(row.rows[0].content_encrypted).toBeNull();
    const wishes = await store.getWishes(a);
    expect(wishes[0].content).toBeNull();
    expect(wishes[0].status).toBe("burned");
  });

  it("refuses to burn a wish that is already burned", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 3, "once is enough");
    await store.burnWish(a, 3);
    await expect(store.burnWish(a, 3)).rejects.toBeInstanceOf(BurnError);
  });
});

describe("seal transition", () => {
  it("flips every writing wish to sealed, enabling burns and blocking edits", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "first wish");
    await store.saveWish(a, 2, "second wish");
    await store.saveWish(a, 13, "the kept wish");

    await store.sealWishes(a);

    const wishes = await store.getWishes(a);
    expect(wishes.map((w) => w.status)).toEqual([
      "sealed",
      "sealed",
      "sealed",
    ]);
    // Sealed wishes burn cleanly (the D4 windowsill flow depends on this).
    const burned = await store.burnWish(a, 1);
    expect(burned.status).toBe("burned");
    expect(burned.content).toBeNull();
    // Edits are now rejected server-side.
    await expect(store.saveWish(a, 2, "an edit after the seal")).rejects.toBeInstanceOf(
      SealedWishError,
    );
  });

  it("seals only the calling participant's writing wishes", async () => {
    const [a, b] = await seedParticipants();
    await store.saveWish(a, 1, "mine");
    await store.saveWish(b, 1, "theirs");
    await store.sealWishes(a);
    const mine = await store.getWishes(a);
    const theirs = await store.getWishes(b);
    expect(mine[0].status).toBe("sealed");
    expect(theirs[0].status).toBe("writing");
  });
});

describe("sealed-wish rejection", () => {
  it("rejects edits through the store once sealed", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "draft");
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 1",
      [a],
    );
    await expect(
      store.saveWish(a, 1, "trying to change a sealed wish"),
    ).rejects.toBeInstanceOf(SealedWishError);
  });

  it("rejects content changes even at the service level, via trigger, once the window closes", async () => {
    // The edit window (migration 0010) allows a sealed→sealed content
    // change only while zero burns exist; the first burn closes it for
    // every slip, and even a raw service-role UPDATE is refused.
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "sealed text");
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 1",
      [a],
    );
    await store.saveWish(a, 2, "the first fire");
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 2",
      [a],
    );
    await store.burnWish(a, 2);
    await expect(
      admin.query(
        "update wishes set content_encrypted = 'forged' where participant_id = $1 and ordinal = 1",
        [a],
      ),
    ).rejects.toThrow(/edit window has closed/);
  });

  it("prevents burned content from ever being set back", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "burn me");
    await store.burnWish(a, 1);
    await expect(
      admin.query(
        "update wishes set content_encrypted = 'resurrected' where participant_id = $1 and ordinal = 1",
        [a],
      ),
    ).rejects.toThrow(/must have null content|no longer be modified/);
  });
});

describe("post-seal edit window (Allie's Dec 21 review)", () => {
  it("stores a sealed wish's edit as ciphertext, decryptable only through the store", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "the original words");
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 1",
      [a],
    );
    const edited = await store.editSealedWish(a, 1, "the revised words");
    expect(edited.content).toBe("the revised words");
    expect(edited.status).toBe("sealed");
    // Same guarantee as saveWish: the column is ciphertext, the round
    // trip decrypts only through the store.
    const row = await admin.query<{ content_encrypted: string }>(
      "select content_encrypted from wishes where participant_id = $1 and ordinal = 1",
      [a],
    );
    expect(row.rows[0].content_encrypted).not.toContain("revised words");
    const wishes = await store.getWishes(a);
    expect(wishes[0].content).toBe("the revised words");
  });

  it("rejects an edit through the trigger once any burn exists", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "still editable");
    await store.saveWish(a, 2, "the first fire");
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 1",
      [a],
    );
    await admin.query(
      "update wishes set status = 'sealed' where participant_id = $1 and ordinal = 2",
      [a],
    );
    // Zero burns: the window is open, the edit lands.
    await store.editSealedWish(a, 1, "edited inside the window");
    // Night 1's burn ceremony completes: the window shuts for every slip.
    await store.burnWish(a, 2);
    await expect(
      store.editSealedWish(a, 1, "edited after the ceremony"),
    ).rejects.toThrow(/edit window has closed/);
  });

  it("never edits a burned slip through the store", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "burn me");
    await store.burnWish(a, 1);
    await expect(
      store.editSealedWish(a, 1, "resurrected"),
    ).rejects.toThrow();
    const wishes = await store.getWishes(a);
    expect(wishes[0].content).toBeNull();
    expect(wishes[0].status).toBe("burned");
  });
});

describe("RLS cross-participant denial", () => {
  // Postgres RLS silently filters SELECT results instead of erroring;
  // the denial property we test is invisibility: b must see none of a's
  // rows and exactly b's own.
  it("hides another participant's wishes from an authenticated session", async () => {
    const [a, b] = await seedParticipants();
    await store.saveWish(a, 1, "a's private wish");
    const cross = await runAs(b, "select * from wishes where participant_id = $1", [a]);
    expect(cross.rows).toHaveLength(0);
    const own = await runAs(b, "select * from wishes", []);
    expect(own.rows).toHaveLength(0); // b has no wishes yet
    await store.saveWish(b, 1, "b's own wish");
    const after = await runAs(b, "select * from wishes", []);
    expect(after.rows).toHaveLength(1);
    expect(after.rows[0].participant_id).toBe(b);
  });

  it("hides another participant's rows even without a where clause", async () => {
    const [a, b] = await seedParticipants();
    await store.saveWish(a, 1, "visible to a only");
    const visible = await runAs(b, "select * from wishes", []);
    expect(visible.rows).toHaveLength(0);
  });

  it("denies inserts claiming another participant's id", async () => {
    const [a, b] = await seedParticipants();
    await expect(
      runAs(
        b,
        "insert into wishes (participant_id, ordinal, content_encrypted) values ($1, 1, 'forged')",
        [a],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("hides another participant's participant row and send log", async () => {
    const [a, b] = await seedParticipants();
    await store.logSend({
      night: 1,
      participantId: a,
      sentAt: new Date(),
      status: "sent",
    });
    const participants = await runAs(b, "select * from participants", []);
    expect(participants.rows).toHaveLength(1); // only b's own row
    expect(participants.rows[0].id).toBe(b);
    const sendLog = await runAs(b, "select * from send_log", []);
    expect(sendLog.rows).toHaveLength(0);
  });

  it("hides everything from an anonymous session", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "secret");
    const wishes = await runAs(null, "select * from wishes", []);
    expect(wishes.rows).toHaveLength(0);
    const participants = await runAs(null, "select * from participants", []);
    expect(participants.rows).toHaveLength(0);
  });
});

describe("deletion completeness", () => {
  it("removes wishes, send-log entries, and the participant in one transaction", async () => {
    const [a] = await seedParticipants();
    await store.saveWish(a, 1, "doomed wish");
    await store.logSend({
      night: 1,
      participantId: a,
      sentAt: new Date(),
      status: "sent",
    });
    const deleted = await store.deleteParticipant(a);
    expect(deleted).toBe(true);
    const wishes = await admin.query("select * from wishes where participant_id = $1", [a]);
    const logs = await admin.query("select * from send_log where participant_id = $1", [a]);
    const participants = await admin.query("select * from participants where id = $1", [a]);
    expect(wishes.rowCount).toBe(0);
    expect(logs.rowCount).toBe(0);
    expect(participants.rowCount).toBe(0);
  });

  it("reports false for an unknown participant", async () => {
    expect(await store.deleteParticipant(randomUUID())).toBe(false);
  });
});

describe("send log", () => {
  it("records and returns entries per night", async () => {
    const [a] = await seedParticipants();
    await store.logSend({
      night: 1,
      participantId: a,
      sentAt: new Date("2026-12-21T20:00:00Z"),
      status: "sent",
    });
    const log = await store.getSendLog(a);
    expect(log).toHaveLength(1);
    expect(log[0].night).toBe(1);
    expect(log[0].status).toBe("sent");
  });
});

/**
 * Open a dedicated connection as the given role and run a query with
 * auth.uid() set through the session GUC — the same mechanism Supabase's
 * PostgREST uses. `null` means anonymous (no claim set). A dedicated
 * Client (not the pooled admin) so the role switch never leaks back into
 * the admin pool.
 */
async function runAs(
  participantId: string | null,
  sql: string,
  params: unknown[],
): Promise<{ rows: Record<string, unknown>[] }> {
  const role = participantId ? "authenticated" : "anon";
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    await client.query(`set role ${role}`);
    if (participantId) {
      await client.query(
        "select set_config('request.jwt.claim.sub', $1, false)",
        [participantId],
      );
    }
    return await client.query(sql, params as never[]);
  } finally {
    await client.end();
  }
}
