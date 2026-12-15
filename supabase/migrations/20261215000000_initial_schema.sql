-- JSoc Cooking: initial schema
-- Each table matches the "Data model" section of the project framework doc.
-- Read top to bottom: types first, then tables, then security rules.

-- ---------------------------------------------------------------------------
-- 1. Shared types (fixed lists of allowed values)
-- ---------------------------------------------------------------------------
create type kashrut_type   as enum ('meat', 'milk', 'parev');
create type member_role    as enum ('admin', 'cook', 'viewer');
create type supplier_type  as enum ('butcher', 'bakery', 'kosher_shop', 'supermarket', 'other');
create type price_source   as enum ('manual', 'estimate', 'partner_feed');
create type event_type     as enum ('fnd', 'shabbat_lunch', 'other');

-- The UK's 14 regulated allergens, stored as text[] on ingredients and recipes.
create table allergen (
  code  text primary key,
  label text not null
);
insert into allergen (code, label) values
  ('celery','Celery'), ('gluten','Cereals containing gluten'), ('crustaceans','Crustaceans'),
  ('eggs','Eggs'), ('fish','Fish'), ('lupin','Lupin'), ('milk','Milk'), ('molluscs','Molluscs'),
  ('mustard','Mustard'), ('tree_nuts','Tree nuts'), ('peanuts','Peanuts'),
  ('sesame','Sesame'), ('soya','Soya'), ('sulphites','Sulphur dioxide and sulphites');

-- ---------------------------------------------------------------------------
-- 2. JSocs, people and roles
-- ---------------------------------------------------------------------------
create table jsoc (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null unique,          -- e.g. "Leeds JSoc"
  university               text,
  city                     text,
  default_budget_per_head  numeric(6,2),                  -- GBP
  typical_attendance       int,
  kashrut_standard         text default 'KLBD',
  created_at               timestamptz not null default now()
);

-- A row per signed-in person. id matches Supabase Auth's user id.
create table profile (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text,
  is_ujs_admin  boolean not null default false,
  created_at    timestamptz not null default now()
);

create table membership (
  user_id  uuid not null references profile(id) on delete cascade,
  jsoc_id  uuid not null references jsoc(id) on delete cascade,
  role     member_role not null default 'viewer',
  primary key (user_id, jsoc_id)
);

-- ---------------------------------------------------------------------------
-- 3. Ingredients, recipes
-- ---------------------------------------------------------------------------
-- One shared master list so the same ingredient merges across recipes.
create table ingredient (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,                 -- "chicken thighs"
  default_unit     text not null,                        -- "g", "ml", "each"
  aisle            text,                                 -- "meat", "bakery", "dry goods"
  kashrut          kashrut_type not null default 'parev',
  allergens        text[] not null default '{}',
  is_vegetarian    boolean not null default true,
  is_vegan         boolean not null default true,
  needs_hechsher   boolean not null default false,       -- show a "check KLBD" link
  created_at       timestamptz not null default now()
);

create table recipe (
  id               uuid primary key default gen_random_uuid(),
  owner_jsoc_id    uuid not null references jsoc(id) on delete cascade,
  copied_from_id   uuid references recipe(id) on delete set null,
  title            text not null,
  servings         int  not null check (servings > 0),
  method           text,
  prep_minutes     int  not null default 0,
  cook_minutes     int  not null default 0,
  rest_minutes     int  not null default 0,
  kashrut          kashrut_type not null default 'parev',
  allergens        text[] not null default '{}',         -- rolled up from ingredients, editable
  is_vegetarian    boolean not null default false,
  is_vegan         boolean not null default false,
  is_shared        boolean not null default false,       -- opt in per recipe
  created_by       uuid references profile(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table recipe_ingredient (
  id             uuid primary key default gen_random_uuid(),
  recipe_id      uuid not null references recipe(id) on delete cascade,
  ingredient_id  uuid not null references ingredient(id),
  quantity       numeric(10,2) not null check (quantity > 0),
  unit           text not null,
  note           text,                                   -- "diced"
  position       int not null default 0
);

-- ---------------------------------------------------------------------------
-- 4. Suppliers and prices
-- ---------------------------------------------------------------------------
-- jsoc_id null = UJS-wide supplier (e.g. a future UJS butcher deal).
create table supplier (
  id           uuid primary key default gen_random_uuid(),
  jsoc_id      uuid references jsoc(id) on delete cascade,
  name         text not null,
  type         supplier_type not null,
  city         text,
  contact      text,
  order_notes  text,
  website      text
);

-- Most specific price wins: this JSoc's own, then UJS-wide, then estimate.
create table price (
  id             uuid primary key default gen_random_uuid(),
  ingredient_id  uuid not null references ingredient(id) on delete cascade,
  supplier_id    uuid references supplier(id) on delete cascade,
  jsoc_id        uuid references jsoc(id) on delete cascade, -- null = UJS-wide
  price_gbp      numeric(8,2) not null check (price_gbp >= 0),
  pack_size      numeric(10,2) not null check (pack_size > 0),
  pack_unit      text not null,
  source         price_source not null default 'manual',
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Events, menus, shopping lists, schedules
-- ---------------------------------------------------------------------------
create table event (
  id                   uuid primary key default gen_random_uuid(),
  jsoc_id              uuid not null references jsoc(id) on delete cascade,
  type                 event_type not null default 'fnd',
  title                text,
  event_date           date not null,
  serve_time           time,
  expected_attendance  int not null check (expected_attendance > 0),
  actual_attendance    int,
  budget_gbp           numeric(8,2),
  actual_spend_gbp     numeric(8,2),
  created_by           uuid references profile(id) on delete set null,
  created_at           timestamptz not null default now()
);

create table menu_item (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references event(id) on delete cascade,
  recipe_id           uuid not null references recipe(id),
  course              text,                              -- "starter", "main", "dessert"
  servings_override   int,
  position            int not null default 0
);

-- Calculated from the menu, then editable by the cook.
create table shopping_item (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references event(id) on delete cascade,
  ingredient_id    uuid references ingredient(id),
  label            text not null,
  quantity         numeric(10,2),
  unit             text,
  supplier_id      uuid references supplier(id) on delete set null,
  price_gbp        numeric(8,2),
  is_manual        boolean not null default false,       -- cook added or overrode it
  is_ticked        boolean not null default false,
  kashrut_checked  boolean not null default false
);

create table schedule_task (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references event(id) on delete cascade,
  recipe_id         uuid references recipe(id) on delete set null,
  label             text not null,
  starts_at         timestamptz not null,
  duration_minutes  int not null default 15,
  assignee          text,
  is_done           boolean not null default false
);

create index on membership (jsoc_id);
create index on recipe (owner_jsoc_id);
create index on recipe (is_shared) where is_shared;
create index on recipe_ingredient (recipe_id);
create index on price (ingredient_id);
create index on event (jsoc_id, event_date);
create index on menu_item (event_id);
create index on shopping_item (event_id);
create index on schedule_task (event_id);

-- ---------------------------------------------------------------------------
-- 6. Helper functions used by the security rules
-- ---------------------------------------------------------------------------
-- "security definer" lets these read membership without tripping its own rules.
create function is_member(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membership where jsoc_id = j and user_id = auth.uid());
$$;

create function can_edit(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membership
                 where jsoc_id = j and user_id = auth.uid() and role in ('admin','cook'));
$$;

create function is_jsoc_admin(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membership
                 where jsoc_id = j and user_id = auth.uid() and role = 'admin');
$$;

create function is_ujs_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_ujs_admin from profile where id = auth.uid()), false);
$$;

-- Create a profile row automatically when someone signs up.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profile (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------------
-- 7. Row-level security: who can see and change what
-- ---------------------------------------------------------------------------
alter table allergen          enable row level security;
alter table jsoc              enable row level security;
alter table profile           enable row level security;
alter table membership        enable row level security;
alter table ingredient        enable row level security;
alter table recipe            enable row level security;
alter table recipe_ingredient enable row level security;
alter table supplier          enable row level security;
alter table price             enable row level security;
alter table event             enable row level security;
alter table menu_item         enable row level security;
alter table shopping_item     enable row level security;
alter table schedule_task     enable row level security;

-- Reference data: any signed-in user reads; cooks add ingredients; UJS admins manage.
create policy "read allergens"   on allergen   for select to authenticated using (true);
create policy "read jsocs"       on jsoc       for select to authenticated using (true);
create policy "ujs manage jsocs" on jsoc       for all    to authenticated using (is_ujs_admin()) with check (is_ujs_admin());
create policy "jsoc admin edits own jsoc" on jsoc for update to authenticated using (is_jsoc_admin(id)) with check (is_jsoc_admin(id));

create policy "read profiles"    on profile    for select to authenticated using (true);
create policy "edit own profile" on profile    for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and is_ujs_admin = (select p.is_ujs_admin from profile p where p.id = auth.uid()));

create policy "see own jsoc members" on membership for select to authenticated using (is_member(jsoc_id) or is_ujs_admin());
create policy "admins manage members" on membership for all to authenticated
  using (is_jsoc_admin(jsoc_id) or is_ujs_admin()) with check (is_jsoc_admin(jsoc_id) or is_ujs_admin());

create policy "read ingredients"  on ingredient for select to authenticated using (true);
create policy "cooks add ingredients" on ingredient for insert to authenticated
  with check (exists (select 1 from membership where user_id = auth.uid() and role in ('admin','cook')) or is_ujs_admin());
create policy "ujs edits ingredients" on ingredient for update to authenticated using (is_ujs_admin()) with check (is_ujs_admin());

-- Recipes: members see their own JSoc's; everyone sees shared ones; cooks edit their own JSoc's.
create policy "read own or shared recipes" on recipe for select to authenticated
  using (is_shared or is_member(owner_jsoc_id) or is_ujs_admin());
create policy "cooks write recipes" on recipe for all to authenticated
  using (can_edit(owner_jsoc_id)) with check (can_edit(owner_jsoc_id));

create policy "read recipe lines" on recipe_ingredient for select to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and (r.is_shared or is_member(r.owner_jsoc_id) or is_ujs_admin())));
create policy "cooks write recipe lines" on recipe_ingredient for all to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)))
  with check (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)));

-- Suppliers and prices: UJS-wide rows (jsoc_id null) visible to all; JSoc rows to members.
create policy "read suppliers" on supplier for select to authenticated using (jsoc_id is null or is_member(jsoc_id) or is_ujs_admin());
create policy "cooks write own suppliers" on supplier for all to authenticated
  using ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin())
  with check ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin());

create policy "read prices" on price for select to authenticated using (jsoc_id is null or is_member(jsoc_id) or is_ujs_admin());
create policy "cooks write own prices" on price for all to authenticated
  using ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin())
  with check ((jsoc_id is not null and can_edit(jsoc_id)) or is_ujs_admin());

-- Events and everything under them: members read, cooks write.
create policy "members read events" on event for select to authenticated using (is_member(jsoc_id) or is_ujs_admin());
create policy "cooks write events"  on event for all    to authenticated using (can_edit(jsoc_id)) with check (can_edit(jsoc_id));

create policy "members read menu" on menu_item for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write menu" on menu_item for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));

create policy "members read list" on shopping_item for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write list" on shopping_item for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));
-- Viewers can tick items off while shopping.
create policy "members tick list" on shopping_item for update to authenticated
  using (exists (select 1 from event e where e.id = event_id and is_member(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and is_member(e.jsoc_id)));

create policy "members read schedule" on schedule_task for select to authenticated
  using (exists (select 1 from event e where e.id = event_id and (is_member(e.jsoc_id) or is_ujs_admin())));
create policy "cooks write schedule" on schedule_task for all to authenticated
  using (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and can_edit(e.jsoc_id)));
create policy "members tick schedule" on schedule_task for update to authenticated
  using (exists (select 1 from event e where e.id = event_id and is_member(e.jsoc_id)))
  with check (exists (select 1 from event e where e.id = event_id and is_member(e.jsoc_id)));
