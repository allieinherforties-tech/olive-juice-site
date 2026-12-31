-- 13 Wishes — the keepsake-viewed marker (Allie's Dec 31 reminder rule).
--
-- Records that the participant has actually opened the keepsake: the
-- reveal screen rendered with the keeper's text served. The Night 13
-- email (Jan 2, 8pm local, schedule unchanged) is now a reminder for
-- people who have NOT yet met their keeper — this marker is the skip
-- lock, the same pattern as the beginning-email marker (0009): not a
-- send_log row, so decideCatchUp never mistakes it for a sent night.
-- ritual_state already cascades with the participant, so delete-
-- everything removes the marker too.

alter table ritual_state
  add column reveal_viewed_at timestamptz;
