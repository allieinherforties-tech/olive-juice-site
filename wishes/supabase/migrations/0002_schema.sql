-- 13 Wishes — schema (spec D2, Architecture §3)
--
-- Identity model: Supabase auth.users owns identity; every table keys to it.
-- `id` columns mirror auth.users.id so RLS policies can compare against
-- auth.uid() with no join. On local Postgres (no Supabase), the auth schema
-- auth.uid() are shimmed by 0001_auth_shim.sql. Migration order:
-- shim 0001, schema 0002, RLS 0003, immutability 0004.

create table participants (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  first_name text,
  timezone text not null,
  city_key text not null,
  created_at timestamptz not null default now()
);

create table wishes (
  participant_id uuid not null references participants (id) on delete cascade,
  ordinal smallint not null check (ordinal between 1 and 13),
  -- Ciphertext only: app-level AES-256-GCM (see src/lib/db/encryption.ts).
  -- A nulled column here is the guarantee that a burned wish is gone.
  content_encrypted text,
  status text not null default 'writing'
    check (status in ('writing', 'sealed', 'burned', 'kept')),
  burned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (participant_id, ordinal)
);

create table send_log (
  id bigint generated always as identity primary key,
  night smallint not null check (night between 1 and 13),
  participant_id uuid not null references participants (id) on delete cascade,
  sent_at timestamptz not null default now(),
  status text not null
    check (status in ('sent', 'failed', 'skipped', 'unsubscribed')),
  unique (night, participant_id)
);

create index wishes_participant_status on wishes (participant_id, status);
