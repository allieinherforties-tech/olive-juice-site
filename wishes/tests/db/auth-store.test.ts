import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { runMigrations } from "@/lib/db/migrate";
import { PostgresWishStore } from "@/lib/db/postgres-store";

/**
 * Auth-identity store tests (spec D3): ensureAuthUser is idempotent —
 * a repeat signup with the same email must find the existing identity,
 * never mint a second one (which would trip the participants unique
 * email constraint and 500 the signup endpoint).
 */

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/wishes_test";

let admin: Pool;
let store: PostgresWishStore;

beforeAll(async () => {
  await runMigrations(DATABASE_URL);
  admin = new Pool({ connectionString: DATABASE_URL });
  store = new PostgresWishStore(DATABASE_URL);
});

afterAll(async () => {
  await admin.end();
  await store.close();
});

beforeEach(async () => {
  await admin.query("delete from participants");
  await admin.query("delete from auth.users where email like 'auth-test-%'");
});

describe("ensureAuthUser", () => {
  it("returns the same id for the same email", async () => {
    const first = await store.ensureAuthUser("auth-test-a@example.com");
    const second = await store.ensureAuthUser("auth-test-a@example.com");
    expect(second).toBe(first);
  });

  it("is case-insensitive on email", async () => {
    const lower = await store.ensureAuthUser("auth-test-b@example.com");
    const upper = await store.ensureAuthUser("Auth-Test-B@Example.com");
    expect(upper).toBe(lower);
  });

  it("keeps a repeat signup from violating the participant email constraint", async () => {
    const id = await store.ensureAuthUser("auth-test-c@example.com");
    await store.upsertParticipant({
      id,
      email: "auth-test-c@example.com",
      firstName: null,
      timezone: "UTC",
      cityKey: "unknown",
    });
    // Second signup, same email: reuses the identity, upsert succeeds.
    const again = await store.ensureAuthUser("auth-test-c@example.com");
    await store.upsertParticipant({
      id: again,
      email: "auth-test-c@example.com",
      firstName: "C",
      timezone: "UTC",
      cityKey: "unknown",
    });
    const participant = await store.getParticipant(again);
    expect(participant?.firstName).toBe("C");
  });
});
