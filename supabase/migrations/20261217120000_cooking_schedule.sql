-- Week 6: cooking schedule, staff rota, and copying plans between events.
--
-- The schedule is a grid of 30-minute slots across the days a JSoc cooks for an
-- event. Dishes from the menu are dropped into slots as tasks, other tasks sit
-- next to them, and each task says how many people it needs and who is on it.

-- 1. Cooking days: which days the JSoc cooks for an event, and the hours.
create table schedule_day (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null references event(id) on delete cascade,
  day       date not null,
  starts    time not null default '10:00',
  ends      time not null default '18:00',
  unique (event_id, day),
  check (ends > starts),
  check (extract(minute from starts) in (0, 30) and extract(second from starts) = 0),
  check (extract(minute from ends) in (0, 30) and extract(second from ends) = 0)
);
create index on schedule_day (event_id);

-- 2. Tasks are placed by UK wall-clock day and time, which is what cooks think
--    in and what stays right across the clocks changing. starts_at (from the
--    first schema) is kept in step by a trigger for anything that reads it.
alter table schedule_task add column day date;
alter table schedule_task add column start_time time;
-- The dish this task is for, when it came from the menu. Removing the dish from
-- the menu removes its tasks.
alter table schedule_task add column menu_item_id uuid references menu_item(id) on delete cascade;
-- Made by "Autofill"; a rebuild replaces these but keeps tasks placed by hand.
alter table schedule_task add column is_auto boolean not null default false;
alter table schedule_task add column position int not null default 0;
alter table schedule_task alter column duration_minutes set default 30;
alter table schedule_task add constraint schedule_task_whole_slots
  check (duration_minutes > 0 and duration_minutes <= 1440 and duration_minutes % 30 = 0) not valid;
alter table schedule_task add constraint schedule_task_helpers_range
  check (helpers_needed between 0 and 50);
alter table schedule_task add constraint schedule_task_on_slot
  check (start_time is null or (extract(minute from start_time) in (0, 30) and extract(second from start_time) = 0));
create index on schedule_task (event_id, day);

create function schedule_task_sync_time() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.day is not null and new.start_time is not null then
    new.starts_at := (new.day + new.start_time) at time zone 'Europe/London';
  elsif new.starts_at is not null then
    new.day := (new.starts_at at time zone 'Europe/London')::date;
    new.start_time := (new.starts_at at time zone 'Europe/London')::time;
  end if;
  return new;
end;
$$;
create trigger schedule_task_sync_time before insert or update on schedule_task
  for each row execute function schedule_task_sync_time();

-- 3. Staff for an event: the people helping cook, and the slots they can't do.
--    unavailable holds slot keys like '2027-01-15 16:30'.
create table event_helper (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references event(id) on delete cascade,
  name         text not null check (length(btrim(name)) between 1 and 60),
  unavailable  text[] not null default '{}',
  position     int not null default 0
);
create unique index event_helper_one_name on event_helper (event_id, lower(btrim(name)));

-- 4. Security rules. Members read; cooks and admins change.
alter table schedule_day enable row level security;
alter table event_helper enable row level security;

create policy "members read cooking days" on schedule_day for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write cooking days" on schedule_day for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));

create policy "members read helpers" on event_helper for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write helpers" on event_helper for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));

grant select, insert, update, delete on schedule_day, event_helper to authenticated;

-- 5. Ticking tasks off. The first schema let any member update a whole task
--    (so a viewer could move or rename it). Replace that with a function that
--    checks membership itself and only ever changes the tick.
drop policy "members tick schedule" on schedule_task;

create function tick_schedule_task(p_task uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update schedule_task t set is_done = p_done
  where t.id = p_task
    and exists (select 1 from event e where e.id = t.event_id and is_member(e.jsoc_id));
  if not found then
    raise exception 'task not found, or not a member of this JSoc' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function tick_schedule_task(uuid, boolean) from public, anon;
grant execute on function tick_schedule_task(uuid, boolean) to authenticated;

-- 6. Copy a schedule from one event to another. Days and tasks move by the gap
--    between the two event dates (a Thursday prep for last week's FND becomes a
--    Thursday prep for this one). Dish tasks join the dish with the same recipe
--    on the new menu; tasks for dishes that aren't on it are skipped. Ticks are
--    cleared. Runs as the caller, so the security rules still apply.
--    Returns how many tasks were copied and how many were skipped.
create function copy_schedule(p_from uuid, p_to uuid, p_replace boolean default false,
                              out copied int, out skipped int)
language plpgsql security invoker set search_path = public as $$
declare
  shift int;
begin
  select t.event_date - f.event_date into shift
  from event f, event t where f.id = p_from and t.id = p_to;
  if shift is null then
    raise exception 'event not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from event e where e.id = p_to and can_edit(e.jsoc_id)) then
    raise exception 'only cooks and admins can change this schedule' using errcode = '42501';
  end if;

  if p_replace then
    delete from schedule_task where event_id = p_to;
    delete from schedule_day where event_id = p_to;
  end if;

  insert into schedule_day (event_id, day, starts, ends)
  select p_to, d.day + shift, d.starts, d.ends from schedule_day d where d.event_id = p_from
  on conflict (event_id, day) do nothing;

  insert into event_helper (event_id, name, unavailable, position)
  select p_to, h.name, '{}', h.position + coalesce((select max(position) + 1 from event_helper where event_id = p_to), 0)
  from event_helper h where h.event_id = p_from
  on conflict do nothing;

  with src as (
    select t.*, mi.recipe_id as dish_recipe,
      (select m2.id from menu_item m2
        where m2.event_id = p_to and m2.recipe_id = mi.recipe_id
        order by m2.position limit 1) as new_menu_item
    from schedule_task t
    left join menu_item mi on mi.id = t.menu_item_id
    where t.event_id = p_from and t.day is not null
  ), ins as (
    insert into schedule_task (event_id, recipe_id, label, day, start_time, starts_at, duration_minutes,
                               helpers_needed, assignees, menu_item_id, is_auto, position, is_done)
    select p_to, s.recipe_id, s.label, s.day + shift, s.start_time, now(), s.duration_minutes,
           s.helpers_needed, s.assignees, s.new_menu_item, s.is_auto, s.position, false
    from src s
    where s.menu_item_id is null or s.new_menu_item is not null
    returning 1
  )
  select (select count(*) from ins),
         (select count(*) from src s where s.menu_item_id is not null and s.new_menu_item is null)
  into copied, skipped;
end;
$$;
revoke execute on function copy_schedule(uuid, uuid, boolean) from public, anon;
grant execute on function copy_schedule(uuid, uuid, boolean) to authenticated;

-- 7. Copy a whole event plan to a new date: the event's details, and whichever
--    of its menu, extras, shopping list changes, to-dos and schedule are asked
--    for. Shopping ticks, "already have it" and done to-dos are cleared.
--    Runs as the caller, so it only works for cooks and admins of the JSoc.
create function copy_event_plan(p_source uuid, p_date date, p_title text, p_attendance int,
                                p_parts text[] default array['menu','extras','shopping','todos','schedule'])
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  src event;
  new_id uuid;
  shift int;
begin
  select * into src from event where id = p_source;
  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;
  if not can_edit(src.jsoc_id) then
    raise exception 'only cooks and admins can copy this event' using errcode = '42501';
  end if;
  shift := p_date - src.event_date;

  insert into event (jsoc_id, type, title, event_date, serve_time, expected_attendance, budget_gbp,
                     kashrut, location, allergy_notes, shabbat_starts, diet_counts, default_supplier_id, created_by)
  values (src.jsoc_id, src.type, coalesce(nullif(btrim(p_title), ''), src.title), p_date, src.serve_time,
          coalesce(p_attendance, src.expected_attendance),
          -- keep the same budget per head when the headcount changes
          case when src.budget_gbp is null then null
               else round(src.budget_gbp * coalesce(p_attendance, src.expected_attendance) / src.expected_attendance, 2) end,
          src.kashrut, src.location, src.allergy_notes, src.shabbat_starts, src.diet_counts,
          src.default_supplier_id, auth.uid())
  returning id into new_id;

  if 'menu' = any(p_parts) then
    insert into menu_item (event_id, recipe_id, course, servings_override, position, diet_track)
    select new_id, recipe_id, course, servings_override, position, diet_track
    from menu_item where event_id = p_source;
  end if;

  if 'extras' = any(p_parts) then
    insert into event_extra (event_id, ingredient_id, per_person, unit, position)
    select new_id, ingredient_id, per_person, unit, position from event_extra where event_id = p_source;
  end if;

  if 'shopping' = any(p_parts) then
    -- Shop choices and hand-added items. Pack counts only carry over when the
    -- headcount is the same, since they were set for that many people.
    insert into shopping_item (event_id, ingredient_id, label, quantity, unit, supplier_id, price_gbp,
                               is_manual, kind, packs_override)
    select new_id, ingredient_id, label, quantity, unit, supplier_id, price_gbp, is_manual, kind,
           case when coalesce(p_attendance, src.expected_attendance) = src.expected_attendance
                then packs_override end
    from shopping_item where event_id = p_source;
  end if;

  if 'todos' = any(p_parts) then
    insert into event_todo (event_id, label, owner, due_at, position)
    select new_id, label, owner, due_at + make_interval(days => shift), position
    from event_todo where event_id = p_source;
  end if;

  if 'schedule' = any(p_parts) then
    perform copy_schedule(p_source, new_id, false);
  end if;

  return new_id;
end;
$$;
revoke execute on function copy_event_plan(uuid, date, text, int, text[]) from public, anon;
grant execute on function copy_event_plan(uuid, date, text, int, text[]) to authenticated;
