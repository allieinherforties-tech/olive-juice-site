# Data layer (spec D2)

The ritual's stored data: participants, wishes, send log.

## Layout

| Path | What |
| --- | --- |
| `supabase/migrations/` | SQL migrations, run in order by Supabase CLI or `src/lib/db/migrate.ts` |
| `src/lib/db/store.ts` | `WishStore` interface — the app's only view of storage — and the `sendingEnabled()` gate |
| `src/lib/db/postgres-store.ts` | Postgres implementation (local Postgres and Supabase Postgres both) |
| `src/lib/db/encryption.ts` | App-level AES-256-GCM for wish content |
| `src/lib/db/migrate.ts` | Minimal migration runner for local/CI Postgres |
| `tests/db/` | Integration + unit tests (RLS, burn, delete, seal, encryption) |

## Decisions

**App-level AES-256-GCM over pgcrypto.** The key never reaches the database
server: pgcrypto would pass plaintext and key through SQL strings (visible in
logs, `pg_stat_statements`, connection inspectors). GCM's auth tag also makes
tampering with a stored ciphertext detectable. The key comes from the
`WISH_ENCRYPTION_KEY` environment variable (32+ chars; an Obvious secret) and
is stretched with scrypt.

**Burn = one UPDATE statement in one transaction.** `status → 'burned'` and
`content_encrypted → null` commit together; afterwards the text does not
exist server-side. A database trigger (`0004_sealed_immutability.sql`)
enforces the transition rules — a burned wish's content can never be set
again, sealed wishes reject edits even from the service role — so no future
code path can regress these guarantees.

**RLS on every table.** Policies compare against `auth.uid()` exactly as
Supabase does; local Postgres gets the same `auth.uid()` via the shim in
`0001_auth_shim.sql` (backed by the `request.jwt.claim.sub` session GUC).
Postgres RLS silently filters reads and raises on forbidden writes; the
tests assert both behaviors.

**Sending gate.** `sendingEnabled()` reads `SENDING_ENABLED`, defaulting
false. Nothing in this layer sends email.

## Running the tests locally

```bash
wishes/scripts/dev-postgres.sh
cd wishes
WISH_ENCRYPTION_KEY="<32+ char key>" npm test
```

CI runs the same suite against a Postgres 17 service container
(`.github/workflows/wishes-ci.yml`).

## Supabase cutover (config-only)

Point `DATABASE_URL` at the Supabase connection string (service role /
session pooler) and run the same migrations; the shim detects the existing
`auth` schema and changes nothing. `SUPABASE_URL` / `SUPABASE_SERVICE_KEY`
arrive as Obvious secrets and are never committed.
