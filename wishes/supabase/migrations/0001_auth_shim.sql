-- Local-Postgres shim for the Supabase pieces the schema depends on.
-- Supabase projects already have all of this; this migration is a no-op
-- there only if gated — so it checks before creating anything and is safe
-- to run on both environments.

-- auth.users: Supabase's identity table. Locally a stand-in with the same
-- shape D2 relies on (id + email).
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'auth') then
    create schema auth;

    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      email text not null
    );

    create function auth.uid() returns uuid
      language sql stable
      as $fn$
        select nullif(
          current_setting('request.jwt.claim.sub', true),
          ''
        )::uuid
      $fn$;
  end if;
end
$$;

-- The roles RLS tests connect as. LOGIN lets a test open a real
-- authenticated session; Supabase ships the same two roles.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon login password null;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated login password null;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
end
$$;


grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
