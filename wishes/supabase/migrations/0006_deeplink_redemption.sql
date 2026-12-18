-- 13 Wishes — deep-link redemption (spec D6).
--
-- Single-use deep links: the nightly email's link opens the day's ritual
-- authenticated exactly once. The send_log row for that night records when
-- its link was used; a second redemption is refused and lands on the
-- magic-link fallback. Null means the link has not been used yet.

alter table send_log
  add column link_used_at timestamptz;
