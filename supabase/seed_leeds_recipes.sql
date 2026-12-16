-- Leeds JSoc recipes from Leo's camp sheets, stored per person (servings = 1).
-- Run after seed.sql. Quantities scale with attendance in the app.

insert into ingredient (name, default_unit, kashrut, allergens, is_vegetarian, is_vegan, needs_hechsher) values
  ('baked beans', 'kg', 'parev', '{}', true, true, true),
  ('beef mince', 'kg', 'meat', '{}', false, false, true),
  ('brown sugar', 'kg', 'parev', '{}', true, true, false),
  ('burgers', 'each', 'meat', '{}', false, false, true),
  ('butter', 'kg', 'milk', '{milk}', true, false, true),
  ('carrots', 'kg', 'parev', '{}', true, true, false),
  ('celery', 'kg', 'parev', '{celery}', true, true, false),
  ('cheese', 'kg', 'milk', '{milk}', true, false, true),
  ('chicken breasts', 'kg', 'meat', '{}', false, false, true),
  ('chicken legs', 'kg', 'meat', '{}', false, false, true),
  ('chips', 'kg', 'parev', '{}', true, true, true),
  ('chopped tomatoes', 'kg', 'parev', '{}', true, true, true),
  ('cous cous', 'kg', 'parev', '{}', true, true, true),
  ('cucumber', 'kg', 'parev', '{}', true, true, false),
  ('eggs', 'each', 'parev', '{eggs}', true, false, false),
  ('fish fingers', 'each', 'parev', '{fish,gluten}', false, false, true),
  ('flour', 'kg', 'parev', '{gluten}', true, true, true),
  ('fried onions', 'kg', 'parev', '{}', true, true, false),
  ('garlic', 'kg', 'parev', '{}', true, true, false),
  ('green beans', 'kg', 'parev', '{}', true, true, false),
  ('honey', 'kg', 'parev', '{}', true, false, true),
  ('lemon juice', 'l', 'parev', '{}', true, true, true),
  ('lemons', 'l', 'parev', '{}', true, true, false),
  ('lettuce', 'kg', 'parev', '{}', true, true, false),
  ('mayonnaise', 'kg', 'parev', '{eggs}', true, false, true),
  ('milk', 'l', 'milk', '{milk}', true, false, true),
  ('mushrooms', 'kg', 'parev', '{}', true, true, false),
  ('mustard', 'kg', 'parev', '{mustard}', true, true, true),
  ('oil', 'l', 'parev', '{}', true, true, true),
  ('olive oil', 'l', 'parev', '{}', true, true, true),
  ('olives', 'kg', 'parev', '{}', true, true, true),
  ('onions', 'kg', 'parev', '{}', true, true, false),
  ('parsnips', 'kg', 'parev', '{}', true, true, false),
  ('pasta', 'kg', 'parev', '{gluten}', true, true, true),
  ('potatoes', 'kg', 'parev', '{}', true, true, false),
  ('red onions', 'kg', 'parev', '{}', true, true, false),
  ('red peppers', 'kg', 'parev', '{}', true, true, false),
  ('rice', 'kg', 'parev', '{}', true, true, false),
  ('salt', 'kg', 'parev', '{}', true, true, false),
  ('sausages', 'each', 'meat', '{}', false, false, true),
  ('sesame oil', 'kg', 'parev', '{sesame}', true, true, true),
  ('shin of beef', 'kg', 'meat', '{}', false, false, true),
  ('soy sauce', 'l', 'parev', '{gluten,soya}', true, true, true),
  ('spaghetti', 'kg', 'parev', '{gluten}', true, true, true),
  ('sugar', 'kg', 'parev', '{}', true, true, false),
  ('sweet potato', 'kg', 'parev', '{}', true, true, false),
  ('toast', 'each', 'parev', '{gluten}', true, true, true),
  ('tomato paste', 'kg', 'parev', '{}', true, true, true),
  ('tomatoes', 'kg', 'parev', '{}', true, true, false),
  ('tuna', 'kg', 'parev', '{fish}', false, false, true),
  ('veggie sausages', 'each', 'parev', '{gluten,soya}', true, false, true),
  ('water', 'l', 'parev', '{}', true, true, false),
  ('yeast', 'kg', 'parev', '{}', true, true, true)
on conflict (name) do nothing;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Jacket Potatoes', 'main', 1, 'milk', '{eggs,fish,milk}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('potatoes', 0.375, 'kg', 0),
  ('tuna', 0.08, 'kg', 1),
  ('mayonnaise', 0.016, 'kg', 2),
  ('baked beans', 0.12, 'kg', 3),
  ('cheese', 0.05, 'kg', 4)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Fish fingers', 'main', 1, 'parev', '{fish,gluten}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('fish fingers', 4.5, 'each', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Full English Breakfast', 'main', 1, 'parev', '{eggs,gluten,soya}', true, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('eggs', 1.0, 'each', 0),
  ('baked beans', 0.1, 'kg', 1),
  ('mushrooms', 0.06, 'kg', 2),
  ('tomatoes', 0.06, 'kg', 3),
  ('fried onions', 0.04, 'kg', 4),
  ('toast', 1.5, 'each', 5),
  ('veggie sausages', 2.0, 'each', 6),
  ('potatoes', 0.1, 'kg', 7)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Mac and cheese', 'main', 1, 'milk', '{gluten,milk}', true, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('pasta', 0.15, 'kg', 0),
  ('milk', 0.12, 'l', 1),
  ('flour', 0.008, 'kg', 2),
  ('butter', 0.008, 'kg', 3),
  ('cheese', 0.05, 'kg', 4)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Pizza', 'main', 1, 'milk', '{fish,gluten,milk}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('flour', 0.1, 'kg', 0),
  ('water', 0.065, 'l', 1),
  ('yeast', 0.001, 'kg', 2),
  ('salt', 0.002, 'kg', 3),
  ('olive oil', 0.003, 'l', 4),
  ('cheese', 0.055, 'kg', 5),
  ('mushrooms', 0.06, 'kg', 6),
  ('olives', 0.03, 'kg', 7),
  ('tuna', 0.04, 'kg', 8),
  ('chopped tomatoes', 0.09, 'kg', 9),
  ('olive oil', 0.001, 'l', 10),
  ('tomato paste', 0.0011, 'kg', 11),
  ('salt', 0.0007, 'kg', 12),
  ('sugar', 0.0004, 'kg', 13)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Chicken Drumsticks', 'main', 1, 'meat', '{}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('chicken legs', 0.2, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Bolognese', 'main', 1, 'meat', '{celery,gluten}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('beef mince', 0.08, 'kg', 0),
  ('onions', 0.02, 'kg', 1),
  ('carrots', 0.01, 'kg', 2),
  ('celery', 0.01, 'kg', 3),
  ('chopped tomatoes', 0.06, 'kg', 4),
  ('tomato paste', 0.003, 'kg', 5),
  ('spaghetti', 0.15, 'kg', 6)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Burgers + Sausages', 'main', 1, 'meat', '{}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('burgers', 1.25, 'each', 0),
  ('sausages', 2.0, 'each', 1)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Chicken wraps', 'main', 1, 'meat', '{gluten,soya}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('chicken breasts', 0.18, 'kg', 0),
  ('onions', 0.025, 'kg', 1),
  ('red onions', 0.015, 'kg', 2),
  ('red peppers', 0.04, 'kg', 3),
  ('lemons', 0.005, 'l', 4),
  ('oil', 0.008, 'l', 5),
  ('soy sauce', 0.005, 'l', 6),
  ('brown sugar', 0.002, 'kg', 7)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Pasta night', 'main', 1, 'milk', '{gluten,milk}', true, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('onions', 0.02, 'kg', 0),
  ('garlic', 0.003, 'kg', 1),
  ('mushrooms', 0.09, 'kg', 2),
  ('butter', 0.01, 'kg', 3),
  ('flour', 0.01, 'kg', 4),
  ('milk', 0.12, 'l', 5),
  ('cheese', 0.025, 'kg', 6),
  ('olive oil', 0.003, 'l', 7),
  ('tomato paste', 0.005, 'kg', 8),
  ('onions', 0.02, 'kg', 9),
  ('pasta', 0.12, 'kg', 10)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Beef stew', 'main', 1, 'meat', '{}', false, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('shin of beef', 0.125, 'kg', 0),
  ('onions', 0.04, 'kg', 1),
  ('red peppers', 0.03, 'kg', 2),
  ('carrots', 0.03, 'kg', 3),
  ('garlic', 0.003, 'kg', 4),
  ('chopped tomatoes', 0.06, 'kg', 5),
  ('olive oil', 0.007, 'kg', 6)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Cous cous', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('cous cous', 0.1, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Potato wedges', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('potatoes', 0.12, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Roast Potatoes', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('potatoes', 0.12, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Rice', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('rice', 0.1, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Chips', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('chips', 0.15, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Fried onions', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('onions', 0.04, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Green beans', 'side', 1, 'parev', '{gluten,sesame,soya}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('green beans', 0.08, 'kg', 0),
  ('garlic', 0.001, 'kg', 1),
  ('sesame oil', 0.003, 'kg', 2),
  ('soy sauce', 0.003, 'kg', 3)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Sweet potato', 'side', 1, 'parev', '{}', true, true from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('sweet potato', 0.1, 'kg', 0)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Carrots and parsnips', 'side', 1, 'parev', '{}', true, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('carrots', 0.05, 'kg', 0),
  ('parsnips', 0.05, 'kg', 1),
  ('honey', 0.006, 'kg', 2)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;

with r as (insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan)
  select id, 'Salad', 'side', 1, 'parev', '{mustard}', true, false from jsoc where name = 'Leeds JSoc' returning id)
insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, position)
select r.id, i.id, v.qty, v.unit, v.pos from r, (values
  ('lettuce', 0.03, 'kg', 0),
  ('red peppers', 0.01, 'kg', 1),
  ('cucumber', 0.02, 'kg', 2),
  ('tomatoes', 0.02, 'kg', 3),
  ('honey', 0.002, 'kg', 4),
  ('lemon juice', 0.004, 'l', 5),
  ('mustard', 0.001, 'kg', 6)
) as v(name, qty, unit, pos) join ingredient i on i.name = v.name;
