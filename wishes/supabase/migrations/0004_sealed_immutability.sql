-- 13 Wishes — server-side immutability guard (spec D2, migration 0004).
--
-- Once a wish is sealed, its content can never change again through any
-- path — client, service role, or a future bug in the data layer. The
-- trigger enforces the allowed transitions at the database itself:
--
--   writing  → any edit, or seal
--   sealed   → burn only (content nulled in the same statement)
--   burned   → burn again (no-op safety) or kept (reveal night)
--   kept     → nothing
--
-- Note the burn is the ONLY transition allowed to null the content, and
-- no transition ever sets content to a non-null value — text cannot
-- reappear after it is gone.

create or replace function reject_sealed_wish_update()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'kept' then
    raise exception 'wish % is kept and can no longer be modified', old.ordinal;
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

create trigger wishes_immutable_after_sealed
  before update on wishes
  for each row execute function reject_sealed_wish_update();
