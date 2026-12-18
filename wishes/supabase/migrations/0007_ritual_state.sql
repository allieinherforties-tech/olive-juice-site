-- 13 Wishes — per-participant ritual meta (spec D3).
--
-- The ritual state beyond individual wishes: when the bowl sealed. The
-- server reconstructs a participant's RitualState from this row plus the
-- wishes table, so the client is never the source of truth for the seal —
-- after sealing, no edit path exists client- or server-side.

create table ritual_state (
  participant_id uuid primary key references participants (id) on delete cascade,
  sealed_at timestamptz,
  revealed_ordinal smallint check (revealed_ordinal between 1 and 13),
  updated_at timestamptz not null default now()
);

alter table ritual_state enable row level security;

create policy ritual_state_all on ritual_state
  for all using (participant_id = auth.uid())
  with check (participant_id = auth.uid());
