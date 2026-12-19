-- 13 Wishes — RLS policies (spec D2, migration 0003).
--
-- On Supabase, auth.uid() is supplied by the platform. On local Postgres the
-- 0002_auth_shim.sql shim provides an equivalent set_config-backed
-- auth.uid(), so these policies run unchanged in both environments.

alter table wishes enable row level security;
alter table participants enable row level security;
alter table send_log enable row level security;

-- A participant sees and touches only their own rows. The service role
-- (used by the server-side data layer) bypasses RLS; these policies exist
-- for every other access path.
create policy participant_all on participants
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy wish_all on wishes
  for all using (participant_id = auth.uid())
  with check (participant_id = auth.uid());

create policy send_log_all on send_log
  for all using (participant_id = auth.uid())
  with check (participant_id = auth.uid());
