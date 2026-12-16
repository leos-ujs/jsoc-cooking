-- Week 3-4: price book and event/menu planner.
-- The event, menu_item and price tables already exist (initial schema). This adds
-- the few fields the planner needs and lets prices work for items bought by count.

-- 1. Events: where it is, and whether the meal is meat, milk or parev.
--    The planner warns when a dish doesn't match the meal (e.g. a milk dessert
--    at a meat FND) or when the menu mixes meat and milk.
alter table event add column location text;
alter table event add column kashrut kashrut_type not null default 'meat';

-- 2. Ingredients: roughly how much one item weighs, so a price "per kg" can cost
--    a recipe written in onions "each", and a price "each" can cost one written in kg.
--    Liquids are treated as 1 ml = 1 g, which is close enough for an estimate.
alter table ingredient add column grams_each numeric(10,2) check (grams_each is null or grams_each > 0);

-- 3. Prices: at most one UJS-wide estimate and one price per JSoc for each
--    ingredient (supplier-specific prices come with the shopping list). The app
--    uses the JSoc's own price first, then the UJS-wide estimate.
create unique index price_one_per_jsoc
  on price (ingredient_id, coalesce(jsoc_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where supplier_id is null;

-- 4. Menus: course uses the same four values as recipes.
alter table menu_item add constraint menu_item_course_check
  check (course is null or course in ('starter', 'main', 'side', 'dessert'));
