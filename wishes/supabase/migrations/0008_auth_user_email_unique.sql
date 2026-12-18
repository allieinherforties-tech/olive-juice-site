-- 13 Wishes — auth identity uniqueness (spec D3).
--
-- Supabase's auth.users enforces one identity per email; the local shim
-- (migration 0001) does not. This index gives the shim the same guarantee
-- so ensureAuthUser's insert-or-get is atomic on both environments —
-- and a repeat signup with the same email finds the existing identity
-- instead of minting a second one.

create unique index if not exists auth_users_email_key
  on auth.users (email);
