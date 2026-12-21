-- 13 Wishes — the post-seal edit window (Allie's Dec 21 review).
--
-- The sealed-immutability guard (migration 0004) kept a sealed wish's
-- content frozen forever. Allie's review opened one window: a sealed jar
-- whose Night 1 burn ceremony has not completed — zero burned wishes for
-- the participant — may edit every slip. The first burn record closes the
-- window for every slip at once, restoring 0004's invariant from that
-- moment on.
--
-- The trigger is the last line of defense behind the route's 409 and the
-- store's status check: no path — client, service role, or a future bug —
-- can change a sealed slip's words once any burn exists.
--
--   writing  → any edit, or seal                        (unchanged)
--   sealed   → sealed edit while zero burns exist       (the window)
--            → burn only once a burn exists             (window closed)
--   burned   → burn again (no-op safety) or kept        (unchanged)
--   kept     → nothing                                  (unchanged)
--
-- The burn is still the ONLY transition allowed to null the content, and
-- no transition ever sets content to a non-null value after a burn.

create or replace function reject_sealed_wish_update()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'kept' then
    raise exception 'wish % is kept and can no longer be modified', old.ordinal;
  end if;

  -- The edit window: sealed → sealed with different content lands only
  -- while the participant has zero burned wishes. The subquery reads the
  -- participant's own rows, so the first burn closes every slip's window
  -- atomically — no per-slip flag to drift.
  if old.status = 'sealed' and new.status = 'sealed' then
    if new.content_encrypted is distinct from old.content_encrypted
       and exists (
         select 1 from wishes w
         where w.participant_id = old.participant_id
           and w.status = 'burned'
       ) then
      raise exception
        'wish % is sealed and its edit window has closed (a burn exists)',
        old.ordinal;
    end if;
    return new;
  end if;

  if old.status in ('sealed', 'burned') then
    if new.status not in ('burned', 'kept') then
      raise exception 'wish % is % and can no longer be modified',
        old.ordinal, old.status;
    end if;
    -- Only the burn may touch content, and only by nulling it.
    if new.status = 'burned' and new.content_encrypted is not null then
      raise exception 'a burned wish must have null content';
    end if;
    if new.status = 'kept'
       and new.content_encrypted is distinct from old.content_encrypted then
      raise exception 'kept wish % cannot change content', old.ordinal;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists wishes_immutable_after_sealed on wishes;

create trigger wishes_immutable_after_sealed
  before update on wishes
  for each row execute function reject_sealed_wish_update();
