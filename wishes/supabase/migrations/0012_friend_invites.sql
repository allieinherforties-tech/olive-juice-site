-- 13 Wishes — the send-to-a-friend ledger (work order OD-8).
--
-- One row per invite email actually sent. The table IS the rate cap: the
-- store's insert counts the participant's rows in the same statement that
-- writes the new one (insert … select … where count < cap), so no path —
-- route, script, or future bug — can push a participant past the jar's
-- lifetime cap of 5 invites.
--
-- Deliberately NOT a send_log row: decideCatchUp reads every "sent"
-- send_log row, and an invite row there would make a participant look a
-- night behind. The friend address is stored for the cap count only —
-- it feeds no sweep, no reminder, no follow-up of any kind. The cascade
-- keeps the one-tap deletion's promise: delete the participant, the
-- invite ledger goes with it.

create table friend_invites (
  id bigint generated always as identity primary key,
  participant_id uuid not null references participants (id) on delete cascade,
  friend_email text not null,
  sent_at timestamptz not null default now()
);

create index friend_invites_participant on friend_invites (participant_id);

alter table friend_invites enable row level security;

create policy friend_invites_all on friend_invites
  for all using (participant_id = auth.uid())
  with check (participant_id = auth.uid());
