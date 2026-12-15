-- Additions based on Leo's past FND, Shabbat lunch and camp planning sheets.
-- Each change is a pattern those sheets used that the first schema missed.

-- 1. Quantities like "vibes it" / "to taste": allow a line with no quantity.
--    Per-person amounts can be tiny (0.0004 kg salt), so keep 4 decimal places.
alter table recipe_ingredient alter column quantity type numeric(12,4);
alter table recipe_ingredient alter column quantity drop not null;
alter table recipe_ingredient drop constraint if exists recipe_ingredient_quantity_check;
alter table recipe_ingredient add constraint recipe_ingredient_quantity_check
  check (quantity is null or quantity > 0);
alter table recipe_ingredient add column to_taste boolean not null default false;

-- 2. Same dish in a meaty and a milky version (e.g. mushroom soup with butter or oil).
alter table recipe add column variant_of_id uuid references recipe(id) on delete set null;

-- 3. Recipes written as numbered steps, with the helpers each step needs.
create table recipe_step (
  id               uuid primary key default gen_random_uuid(),
  recipe_id        uuid not null references recipe(id) on delete cascade,
  position         int  not null,
  instruction      text not null,                 -- "Check eggs for blood spots"
  day_offset       int  not null default 0,       -- 0 = cook day, -1 = day before
  minutes          int,
  helpers_needed   int  not null default 1
);
create index on recipe_step (recipe_id);

-- 4. Dietary tracks: the main menu plus vegetarian / gluten-free alternatives,
--    each with its own headcount.
alter table event add column diet_counts jsonb not null default '{}'::jsonb;  -- {"vegetarian": 12, "gluten_free": 3}
alter table event add column allergy_notes text;   -- anonymised, e.g. "2 tree nut, 1 kiwi"; never names
alter table event add column shabbat_starts time;  -- drives the schedule's hard stop
alter table menu_item add column diet_track text not null default 'all';  -- 'all', 'vegetarian', 'gluten_free'

-- 5. Shopping lists hold more than food, and some items are already in stock.
create type shopping_kind as enum ('food', 'drinks', 'kiddush', 'disposables', 'fee', 'other');
alter table shopping_item add column kind shopping_kind not null default 'food';
alter table shopping_item add column in_stock boolean not null default false;
alter table ingredient add column kind shopping_kind not null default 'food';

-- 6. Per-person extras the sheets always added (drinks, grape juice, plates).
create table event_extra_template (
  id              uuid primary key default gen_random_uuid(),
  jsoc_id         uuid references jsoc(id) on delete cascade,   -- null = UJS default
  label           text not null,                                 -- "Soft drinks"
  kind            shopping_kind not null,
  per_person      numeric(10,4) not null,                        -- 0.4 = 0.4 L a head
  unit            text not null
);

-- 7. The week's to-dos that aren't cooking: order chicken, order challah,
--    book the room, cleaning rota.
create table event_todo (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references event(id) on delete cascade,
  label       text not null,
  owner       text,
  due_at      timestamptz,
  is_done     boolean not null default false,
  position    int not null default 0
);
create index on event_todo (event_id);

-- 8. Schedule tasks name several helpers, like the old rota grids.
alter table schedule_task add column helpers_needed int not null default 1;
alter table schedule_task add column assignees text[] not null default '{}';

-- 9. Imperial and kitchen units (oz, lb, cups, tbsp) convert to metric.
create table unit_conversion (
  unit        text primary key,
  base_unit   text not null,     -- 'g', 'ml' or 'each'
  factor      numeric not null   -- 1 unit = factor × base_unit
);
insert into unit_conversion values
  ('g','g',1), ('kg','g',1000), ('oz','g',28.3495), ('lb','g',453.592),
  ('ml','ml',1), ('l','ml',1000), ('tsp','ml',5), ('tbsp','ml',15), ('cup','ml',240),
  ('each','each',1);

-- Security rules for the new tables.
alter table recipe_step          enable row level security;
alter table event_extra_template enable row level security;
alter table event_todo           enable row level security;
alter table unit_conversion      enable row level security;

create policy "read recipe steps" on recipe_step for select to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and (r.is_shared or is_member(r.owner_jsoc_id) or is_ujs_admin())));
create policy "cooks write recipe steps" on recipe_step for all to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)))
  with check (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)));

create policy "read extras" on event_extra_template for select to authenticated
  using (jsoc_id is null or is_member(jsoc_id) or is_ujs_admin());
create policy "write extras" on event_extra_template for all to authenticated
  using ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin())
  with check ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin());

create policy "members read todos" on event_todo for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write todos" on event_todo for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));

create policy "read units" on unit_conversion for select to authenticated using (true);
