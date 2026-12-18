-- 13 Wishes — auth identity uniqueness (spec D3).
--
-- Supabase's auth.users enforces one identity per email; the local shim
-- (migration 0001) does not. This index gives the shim the same guarantee
-- so ensureAuthUser's insert-or-get is atomic on both environments —
-- and a repeat signup with the same email finds the existing identity
-- instead of minting a second one.
--
-- Real Supabase: auth.users is owned by supabase_auth_admin and GoTrue
-- already enforces email uniqueness, so this is a no-op there. Creating
-- the index as postgres fails with "must be owner of table users" (found
-- in the live cutover run), so the shim is detected by the absence of
-- GoTrue's encrypted_password column.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'auth'
      and table_name = 'users'
      and column_name = 'encrypted_password'
  ) then
    create unique index if not exists auth_users_email_key
      on auth.users (email);
  end if;
end
$$;
