-- 13 Wishes — the beginning-email marker (spec OD-5).
--
-- Records that the one-time beginning email went out, so the seal-path
-- send and the nightly safety net are idempotent: the marker, not the
-- request, is the lock. Deliberately NOT a send_log row — decideCatchUp
-- reads every "sent" send_log row, and a beginning-email row there would
-- make a participant look a night behind. ritual_state already cascades
-- with the participant, so delete-everything removes the marker too.

alter table ritual_state
  add column beginning_email_sent_at timestamptz;
