-- Week 5: dietary counts, meal extras and the shopping list.

-- 1. Dietary counts already live in event.diet_counts (jsonb), shaped like
--    {"vegetarian": 12, "vegan": 3, "gluten_free": 2,
--     "allergens": {"tree_nuts": 2, "sesame": 1},
--     "other": [{"label": "kiwi", "count": 1}]}
--    and menu_item.diet_track says who a dish is for: 'all', 'vegetarian',
--    'vegan', 'gluten_free' or 'allergen:<code>'. Nothing to change here.

-- 2. Meal extras: drinks, challah, grape juice and disposables, costed per head.
--    Templates (UJS-wide when jsoc_id is null, or a JSoc's own) are copied onto
--    each new event, where the cook can change or remove them.
alter table event_extra_template add column ingredient_id uuid references ingredient(id) on delete cascade;
alter table event_extra_template add column position int not null default 0;
-- Which meals a template applies to; empty = all.
alter table event_extra_template add column event_types event_type[] not null default '{}';

create table event_extra (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references event(id) on delete cascade,
  ingredient_id  uuid not null references ingredient(id),
  per_person     numeric(10,4) not null check (per_person >= 0),   -- 0.4 = 0.4 l of drink a head
  unit           text not null,
  position       int not null default 0,
  unique (event_id, ingredient_id)
);
create index on event_extra (event_id);

alter table event_extra enable row level security;
create policy "members read extras" on event_extra for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write extras" on event_extra for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));
grant select, insert, update, delete on event_extra to authenticated;

-- 3. Shopping list. The list is worked out from the menu and extras every time
--    it's opened, so it never goes stale. shopping_item rows store only what the
--    cook changed: the shop, "already have it", ticks, a different number of
--    packs, or a hand-added item (ingredient_id null).
alter table shopping_item add column packs_override numeric(10,2) check (packs_override is null or packs_override >= 0);
create unique index shopping_item_one_per_ingredient
  on shopping_item (event_id, ingredient_id) where ingredient_id is not null;

-- The shop most things come from for this event (meat and bakery items go to
-- the JSoc's butcher and bakery when it has them).
alter table event add column default_supplier_id uuid references supplier(id) on delete set null;

-- 4. Anyone in the JSoc (viewers too) can tick items off while shopping. A line
--    worked out from the menu has no row until someone changes it, and viewers
--    can't insert rows, so ticking goes through this function, which checks
--    membership itself and only ever touches the tick.
create function tick_shopping_item(p_event uuid, p_ingredient uuid, p_label text, p_ticked boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from event e where e.id = p_event and is_member(e.jsoc_id)) then
    raise exception 'not a member of this JSoc' using errcode = '42501';
  end if;
  update shopping_item set is_ticked = p_ticked where event_id = p_event and ingredient_id = p_ingredient;
  if not found then
    insert into shopping_item (event_id, ingredient_id, label, is_ticked)
    values (p_event, p_ingredient, left(p_label, 200), p_ticked);
  end if;
end;
$$;
revoke execute on function tick_shopping_item(uuid, uuid, text, boolean) from public, anon;
grant execute on function tick_shopping_item(uuid, uuid, text, boolean) to authenticated;
