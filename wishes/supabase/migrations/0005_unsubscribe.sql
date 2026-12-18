-- 13 Wishes — unsubscribe support (spec D6).
--
-- Unsubscribe pauses the nightly sends without touching a single wish:
-- the wishes, their stars, and the send history stay exactly as they are.
-- Null means still subscribed; a timestamp means the 8pm bell is off.

alter table participants
  add column unsubscribed_at timestamptz;
