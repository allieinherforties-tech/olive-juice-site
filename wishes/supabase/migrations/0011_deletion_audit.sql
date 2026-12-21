-- 13 Wishes — deletion audit (work order OD-7, deliverable D4).
--
-- The Dec 21 investigation was blind because nothing recorded the delete:
-- the only trail was the absence it left behind. Every participant
-- deletion lands here first, inside the same transaction as the delete
-- itself, so no commit exists in which a jar vanished unrecorded.
--
-- The table deliberately has NO foreign key to participants — the cascade
-- that removes the jar must never remove the record of it. session_participant_id
-- equals participant_id in every path today; it is recorded separately so
-- the next incident can distinguish who held the session from whose jar
-- burned. RLS is enabled with no policies: participants can neither read
-- nor write the audit trail; the server-side store (service role) bypasses.

create table deletion_audit (
  id bigint generated always as identity primary key,
  participant_id uuid not null,
  session_participant_id uuid not null,
  host text not null,
  deleted_at timestamptz not null default now()
);

alter table deletion_audit enable row level security;
