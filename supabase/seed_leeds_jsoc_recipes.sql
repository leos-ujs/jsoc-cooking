-- More Leeds JSoc recipes, from Leo's Friday night dinner and Shabbat lunch planning sheets.
-- Run after seed_leeds_recipes.sql and the recipe_course migration. Safe to re-run:
-- an ingredient or recipe that already exists is skipped.

insert into ingredient (name, default_unit, kashrut, allergens, is_vegetarian, is_vegan, needs_hechsher) values
  ('soup pack', 'kg', 'meat', '{}', false, false, true),
  ('chicken stock', 'kg', 'meat', '{celery}', false, false, true),
  ('vegetable stock', 'kg', 'parev', '{celery}', true, true, true),
  ('butternut squash', 'each', 'parev', '{}', true, true, false),
  ('courgette', 'kg', 'parev', '{}', true, true, false),
  ('aubergine', 'kg', 'parev', '{}', true, true, false),
  ('chicken (cut in eighths)', 'kg', 'meat', '{}', false, false, true),
  ('bbq sauce', 'kg', 'parev', '{mustard}', true, true, true),
  ('nando''s sauce', 'kg', 'parev', '{}', true, true, true),
  ('new potatoes', 'kg', 'parev', '{}', true, true, false),
  ('dried thyme', 'kg', 'parev', '{}', true, true, true),
  ('paprika', 'kg', 'parev', '{}', true, true, true),
  ('garlic granules', 'kg', 'parev', '{}', true, true, true),
  ('black pepper', 'kg', 'parev', '{}', true, true, true),
  ('pearl barley', 'kg', 'parev', '{gluten}', true, true, true),
  ('red kidney beans', 'kg', 'parev', '{}', true, true, true),
  ('cannellini beans', 'kg', 'parev', '{}', true, true, true),
  ('fresh ginger', 'each', 'parev', '{}', true, true, false),
  ('mild curry powder', 'kg', 'parev', '{}', true, true, true),
  ('garam masala', 'kg', 'parev', '{}', true, true, true),
  ('ground turmeric', 'kg', 'parev', '{}', true, true, true),
  ('gluten-free flour', 'kg', 'parev', '{}', true, true, true),
  ('spring onions', 'kg', 'parev', '{}', true, true, false),
  ('fresh parsley', 'kg', 'parev', '{}', true, true, false),
  ('matzo meal', 'kg', 'parev', '{gluten}', true, true, true),
  ('white cabbage', 'each', 'parev', '{}', true, true, false),
  ('cocoa powder', 'kg', 'parev', '{}', true, true, true),
  ('self-raising flour', 'kg', 'parev', '{gluten}', true, true, true),
  ('margarine', 'kg', 'parev', '{}', true, true, true),
  ('apples', 'each', 'parev', '{}', true, true, false),
  ('oats', 'kg', 'parev', '{gluten}', true, true, true),
  ('demerara sugar', 'kg', 'parev', '{}', true, true, false),
  ('cinnamon', 'kg', 'parev', '{}', true, true, true),
  ('dark chocolate', 'kg', 'parev', '{soya}', true, true, true),
  ('caster sugar', 'kg', 'parev', '{}', true, true, false),
  ('baking powder', 'kg', 'parev', '{}', true, true, true),
  ('chocolate chips', 'kg', 'parev', '{soya}', true, true, true),
  ('bicarbonate of soda', 'kg', 'parev', '{}', true, true, true),
  ('marshmallows', 'kg', 'parev', '{}', false, false, true),
  ('digestive biscuits', 'kg', 'parev', '{gluten}', true, true, true),
  ('golden syrup', 'l', 'parev', '{}', true, true, true),
  ('passata', 'kg', 'parev', '{}', true, true, true),
  ('dried basil', 'kg', 'parev', '{}', true, true, true),
  ('sunflower oil', 'l', 'parev', '{}', true, true, true)
on conflict (name) do nothing;

-- Chicken soup
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Chicken soup', 'starter', 1, 'meat', '{celery}', false, false, 30, 120 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Chicken soup')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('soup pack', 0.0875, 'kg', 'chicken soup bones/pack (1.75 kg feeds 20)', false, 0),
    ('carrots', 0.25, 'each', 'about 10 per 40 people', false, 1),
    ('onions', 0.125, 'each', 'about 5 per 40 people', false, 2),
    ('celery', 0.17, 'each', 'sticks, about 20 for 120', false, 3),
    ('chicken stock', null, 'kg', 'about half a tub per 40 people', true, 4),
    ('salt', null, 'kg', null, true, 5),
    ('black pepper', null, 'kg', null, true, 6)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Peel the carrots and onions; wash the celery.'),
  (1, 'Chop the vegetables into big chunks.'),
  (2, 'Put the soup packs in the pots, cover with water and bring to the boil. Skim off the scum.'),
  (3, 'Add the vegetables and stock, then simmer for about 2 hours.'),
  (4, 'Season to taste.')
) as s(pos, txt);

-- Butternut squash soup
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Butternut squash soup', 'starter', 30, 'parev', '{}', true, true, 30, 60 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Butternut squash soup')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('butternut squash', 2, 'each', 'peeled and cut into chunks', false, 0),
    ('onions', 1, 'each', 'diced', false, 1),
    ('carrots', 7, 'each', '6 to 8, cut into chunks', false, 2),
    ('potatoes', 4, 'each', 'large, peeled and cut into chunks', false, 3),
    ('garlic', 4, 'each', 'cloves, peeled', false, 4),
    ('oil', null, 'l', 'enough to cover the bottom of the pot', true, 5),
    ('salt', null, 'kg', null, true, 6),
    ('black pepper', null, 'kg', null, true, 7)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Pour some oil into the pot, just enough to lightly cover the bottom.'),
  (1, 'Add the diced onion and sauté until translucent.'),
  (2, 'Add the rest of the vegetables and mix well.'),
  (3, 'Fill the pot three-quarters full with water.'),
  (4, 'Bring to the boil, then simmer for 45 minutes to an hour.'),
  (5, 'When a knife slides easily through the squash, take it off the heat.'),
  (6, 'Blend until smooth with a hand blender. Add water if it is too thick.'),
  (7, 'Season to taste and serve.')
) as s(pos, txt);

-- Vegetable soup
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Vegetable soup', 'starter', 6, 'parev', '{celery}', true, true, 20, 45 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Vegetable soup')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('carrots', 0.2, 'kg', null, false, 0),
    ('onions', 1, 'each', null, false, 1),
    ('celery', 0.1, 'kg', null, false, 2),
    ('courgette', 0.2, 'kg', null, false, 3),
    ('potatoes', 0.9, 'kg', null, false, 4),
    ('garlic', 2, 'each', 'cloves', false, 5),
    ('vegetable stock', 0.03, 'kg', 'powder', false, 6),
    ('olive oil', 30, 'ml', null, false, 7)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Peel and chop all the vegetables.'),
  (1, 'Sauté the onions and garlic in the oil.'),
  (2, 'Add the other vegetables, the stock and enough water to cover.'),
  (3, 'Simmer until the potatoes are soft, about 40 minutes.'),
  (4, 'Blend (or leave chunky) and season to taste.')
) as s(pos, txt);

-- Mushroom soup
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Mushroom soup', 'starter', 6, 'parev', '{celery,gluten}', true, true, 20, 40 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Mushroom soup')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('mushrooms', 0.5, 'kg', 'chopped', false, 0),
    ('onions', 2, 'each', null, false, 1),
    ('garlic', 1, 'each', 'clove', false, 2),
    ('flour', 2, 'tbsp', null, false, 3),
    ('vegetable stock', 0.03, 'kg', 'powder', false, 4),
    ('olive oil', 30, 'ml', 'parev version; use butter for a milky meal', false, 5)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Chop the onions and mushrooms; peel the garlic.'),
  (1, 'Sauté the onions and garlic in the oil until soft.'),
  (2, 'Add the mushrooms and cook until they release their juices.'),
  (3, 'Stir in the flour, then add the stock and water.'),
  (4, 'Simmer for 20 minutes, blend and season to taste.')
) as s(pos, txt);

-- Tomato soup
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Tomato soup', 'starter', 6, 'parev', '{celery}', true, true, 20, 40 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Tomato soup')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('tomatoes', 1, 'kg', 'chopped', false, 0),
    ('onions', 1, 'each', null, false, 1),
    ('celery', 1, 'each', 'stick', false, 2),
    ('carrots', 1, 'each', null, false, 3),
    ('vegetable stock', 0.03, 'kg', 'powder', false, 4),
    ('tomato paste', 30, 'ml', 'tomato purée', false, 5),
    ('olive oil', 30, 'ml', null, false, 6)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Chop the onions, celery, carrots and tomatoes.'),
  (1, 'Sauté the onions, celery and carrot in the oil.'),
  (2, 'Add the tomatoes, purée, stock and water to cover.'),
  (3, 'Simmer for 30 minutes, blend and season to taste.')
) as s(pos, txt);

-- Roast chicken
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Roast chicken', 'main', 1, 'meat', '{celery,gluten,mustard,soya}', false, false, 90, 90 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Roast chicken')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('chicken (cut in eighths)', 0.25, 'kg', 'order from Gourmet; ask for the 10% discount', false, 0),
    ('onions', 0.025, 'kg', 'half rings', false, 1),
    ('garlic', 0.125, 'each', 'whole bulbs', false, 2),
    ('lemons', 0.1, 'each', null, false, 3),
    ('bbq sauce', 0.03, 'kg', null, false, 4),
    ('nando''s sauce', 0.01, 'kg', 'medium', false, 5),
    ('honey', 0.0255, 'kg', null, false, 6),
    ('soy sauce', 0.005, 'l', 'gluten-free (Kikkoman GF) if needed', false, 7),
    ('carrots', null, 'kg', 'a bag, roughly chopped', true, 8),
    ('celery', null, 'kg', 'a bag, roughly chopped', true, 9)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Wash the chicken lightly and remove the plastic tags.'),
  (1, 'Cut the onions into half rings.'),
  (2, 'Peel and roughly chop the carrots and celery (the food processor slicer works).'),
  (3, 'Peel the garlic: top and tail each clove, crush with the flat of the knife and the skin comes off.'),
  (4, 'Preheat the oven to 180°C.'),
  (5, 'Season the chicken with the sauces, honey, lemon and garlic, and lay it over the vegetables in trays.'),
  (6, 'Cook for 40 minutes, flip, cook 40 more, then flip once more for a crisp top. Top up with water and baste as needed.'),
  (7, 'Divide into trays and double-seal with foil so it doesn''t dry out.')
) as s(pos, txt);

-- Chullent
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Chullent', 'main', 1, 'meat', '{gluten,mustard}', false, false, 60, 1080 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Chullent')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('shin of beef', 0.064, 'kg', 'chullent meat', false, 0),
    ('potatoes', 0.05, 'kg', 'all-rounders', false, 1),
    ('pearl barley', 0.06, 'kg', null, false, 2),
    ('onions', 0.12, 'each', null, false, 3),
    ('bbq sauce', 0.0096, 'kg', null, false, 4),
    ('red kidney beans', 0.016, 'kg', 'tinned', false, 5),
    ('cannellini beans', 0.016, 'kg', 'tinned', false, 6),
    ('chopped tomatoes', 0.016, 'kg', 'tinned', false, 7),
    ('water', null, 'l', 'to cover', true, 8)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Wash and season the chullent meat.'),
  (1, 'Dice the onions and sauté them in the chullent pots.'),
  (2, 'Add the meat once the onions are soft.'),
  (3, 'Peel and chop the potatoes (on Friday) and add after about 20 minutes.'),
  (4, 'Add the beans and chopped tomatoes, then the seasonings and the barley.'),
  (5, 'Add water and leave on until Shabbat lunch.')
) as s(pos, txt);

-- Savoury mince (basar)
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Savoury mince (basar)', 'main', 50, 'meat', '{}', false, false, 20, 60 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Savoury mince (basar)')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('beef mince', 4, 'kg', null, false, 0),
    ('onions', 5, 'each', null, false, 1),
    ('passata', 0.4, 'kg', null, false, 2),
    ('tomato paste', 0.24, 'kg', 'tomato purée', false, 3),
    ('garlic', null, 'kg', 'a few tubes of garlic paste', true, 4),
    ('dried basil', null, 'kg', null, true, 5)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Dice the onions and fry until soft.'),
  (1, 'Add the mince and brown it, breaking it up.'),
  (2, 'Stir in the garlic, passata, tomato purée and basil.'),
  (3, 'Simmer for about 45 minutes and season to taste.')
) as s(pos, txt);

-- Veggie katsu curry
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Veggie katsu curry', 'main', 4, 'parev', '{celery,gluten,soya}', true, true, 20, 40 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Veggie katsu curry')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('onions', 1, 'each', null, false, 0),
    ('carrots', 2, 'each', null, false, 1),
    ('fresh ginger', null, 'each', 'a 3 cm piece', true, 2),
    ('garlic', 3, 'each', 'cloves', false, 3),
    ('mild curry powder', 1, 'tbsp', null, false, 4),
    ('garam masala', 1, 'tsp', null, false, 5),
    ('ground turmeric', 0.5, 'tsp', null, false, 6),
    ('gluten-free flour', 1, 'tbsp', null, false, 7),
    ('vegetable stock', 400, 'ml', null, false, 8),
    ('soy sauce', 1, 'tbsp', null, false, 9),
    ('sweet potato', 0.5, 'kg', null, false, 10)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Chop the onion, carrots and sweet potato; grate the ginger and garlic.'),
  (1, 'Soften the onion, carrot, ginger and garlic in a little oil.'),
  (2, 'Stir in the curry powder, garam masala, turmeric and flour and cook for a minute.'),
  (3, 'Gradually add the stock, then the soy sauce and sweet potato.'),
  (4, 'Simmer until the sweet potato is soft, then blend the sauce if you like it smooth.')
) as s(pos, txt);

-- Cous cous salad
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Cous cous salad', 'side', 1, 'parev', '{gluten}', true, true, 30, 0 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Cous cous salad')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('cous cous', 0.02, 'kg', null, false, 0),
    ('tomatoes', 0.25, 'each', 'diced', false, 1),
    ('cucumber', 0.075, 'each', 'diced', false, 2),
    ('red peppers', 0.15, 'each', 'diced', false, 3),
    ('red onions', 0.12, 'each', 'diced', false, 4),
    ('spring onions', 0.003, 'kg', null, false, 5),
    ('fresh parsley', null, 'kg', null, true, 6),
    ('olive oil', null, 'l', 'and a vinaigrette', true, 7),
    ('salt', null, 'kg', null, true, 8),
    ('black pepper', null, 'kg', null, true, 9)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Measure the cous cous into a tray.'),
  (1, 'Pour over hot water from the urn (1.1 to 1.2 litres per kg of cous cous).'),
  (2, 'Season with olive oil, salt and pepper.'),
  (3, 'Dice the tomatoes, cucumbers, red onions and peppers (on Shabbat morning if it is for lunch).'),
  (4, 'Mix in the vegetables, herbs and vinaigrette.')
) as s(pos, txt);

-- Potato kugel
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Potato kugel', 'side', 50, 'parev', '{eggs}', true, false, 40, 90 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Potato kugel')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('potatoes', 8, 'kg', 'peeled and grated', false, 0),
    ('onions', 8, 'each', 'grated', false, 1),
    ('eggs', 20, 'each', null, false, 2),
    ('olive oil', 480, 'ml', '2 cups', false, 3),
    ('salt', null, 'kg', null, true, 4),
    ('black pepper', null, 'kg', null, true, 5)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 200°C and oil the trays.'),
  (1, 'Grate the potatoes and onions and squeeze out the liquid.'),
  (2, 'Mix with the eggs, oil, salt and pepper.'),
  (3, 'Spread in the trays and bake for about 1 hour 30 minutes until golden.')
) as s(pos, txt);

-- Sweet potato kugel
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Sweet potato kugel', 'side', 50, 'parev', '{eggs,gluten}', true, false, 30, 60 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Sweet potato kugel')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('sweet potato', 2.4, 'kg', 'peeled and grated', false, 0),
    ('onions', 2, 'each', 'grated', false, 1),
    ('eggs', 8, 'each', null, false, 2),
    ('oil', 0.3, 'l', null, false, 3),
    ('matzo meal', 0.35, 'kg', null, false, 4)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 180°C and oil a tray.'),
  (1, 'Grate the sweet potatoes and onions.'),
  (2, 'Mix with the eggs, oil and matzo meal and season.'),
  (3, 'Bake for about an hour until set and golden.')
) as s(pos, txt);

-- Coleslaw
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Coleslaw', 'side', 50, 'parev', '{eggs}', true, false, 30, 0 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Coleslaw')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('carrots', 2, 'kg', 'grated', false, 0),
    ('white cabbage', 2, 'each', 'shredded', false, 1),
    ('onions', 2, 'each', 'finely sliced', false, 2),
    ('mayonnaise', 0.5, 'kg', null, false, 3)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Grate the carrots, shred the cabbage and finely slice the onions.'),
  (1, 'Mix with the mayonnaise and season to taste.')
) as s(pos, txt);

-- Mixed roast vegetables
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Mixed roast vegetables', 'side', 120, 'parev', '{}', true, true, 45, 60 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Mixed roast vegetables')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('aubergine', 9, 'kg', null, false, 0),
    ('courgette', 7.5, 'kg', null, false, 1),
    ('red peppers', 6.25, 'kg', 'mixed peppers', false, 2),
    ('red onions', 1, 'kg', null, false, 3),
    ('olive oil', null, 'l', null, true, 4),
    ('salt', null, 'kg', null, true, 5),
    ('black pepper', null, 'kg', null, true, 6)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 200°C.'),
  (1, 'Chop the aubergines, courgettes, peppers and red onions into even chunks.'),
  (2, 'Toss with olive oil, salt and pepper and spread over trays.'),
  (3, 'Roast for about an hour, turning halfway.')
) as s(pos, txt);

-- Hot chocolate fudge cake
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Hot chocolate fudge cake', 'dessert', 1, 'parev', '{eggs,gluten}', true, false, 30, 40 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Hot chocolate fudge cake')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('eggs', 0.3, 'each', 'cake', false, 0),
    ('sugar', 0.017, 'kg', 'cake', false, 1),
    ('self-raising flour', 0.014, 'kg', 'cake', false, 2),
    ('cocoa powder', 0.0085, 'kg', 'cake', false, 3),
    ('margarine', 0.017, 'kg', 'cake', false, 4),
    ('water', 4.436, 'ml', 'hot, for the cake', false, 5),
    ('cocoa powder', 0.00567, 'kg', 'sauce', false, 6),
    ('water', 28.4, 'ml', 'hot, for the sauce', false, 7),
    ('sugar', 0.0113, 'kg', 'sauce', false, 8)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 180°C.'),
  (1, 'Check every egg for blood spots (crack each into a cup first) and add to a bowl.'),
  (2, 'Measure out the sugar, self-raising flour, cocoa, margarine and hot water for the cake and combine.'),
  (3, 'In a separate bowl, combine the sauce ingredients: cocoa, hot water and sugar.'),
  (4, 'Pour the cake mixture into trays about a third full; it rises a lot, so spread it out.'),
  (5, 'Pour the sauce over the cake mixture, roughly the same volume as the cake mix.'),
  (6, 'Bake at 180°C for 40 minutes on the middle shelf. It will be cooked but still look wobbly.')
) as s(pos, txt);

-- Apple crumble
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Apple crumble', 'dessert', 5, 'parev', '{gluten}', true, true, 20, 40 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Apple crumble')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('apples', 5, 'each', 'or tinned apples', false, 0),
    ('flour', 0.14, 'kg', 'plain', false, 1),
    ('oats', 0.085, 'kg', null, false, 2),
    ('margarine', 0.113, 'kg', null, false, 3),
    ('demerara sugar', 0.113, 'kg', null, false, 4),
    ('cinnamon', null, 'kg', null, true, 5)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 180°C.'),
  (1, 'Peel, core and slice the apples into a tray and sprinkle with cinnamon.'),
  (2, 'Rub the margarine into the flour, then stir in the oats and sugar.'),
  (3, 'Scatter the crumble over the apples.'),
  (4, 'Bake for about 40 minutes until golden.')
) as s(pos, txt);

-- Chocolate brownies
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Chocolate brownies', 'dessert', 8, 'parev', '{eggs,gluten,soya}', true, false, 20, 30 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Chocolate brownies')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('margarine', 0.11, 'kg', null, false, 0),
    ('dark chocolate', 0.11, 'kg', 'plain', false, 1),
    ('caster sugar', 0.225, 'kg', null, false, 2),
    ('eggs', 2, 'each', null, false, 3),
    ('flour', 0.11, 'kg', 'plain', false, 4),
    ('baking powder', 0.5, 'tsp', null, false, 5),
    ('salt', null, 'kg', 'a pinch', true, 6)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 180°C and line a tray.'),
  (1, 'Melt the margarine and chocolate together.'),
  (2, 'Whisk in the sugar, then the eggs (checked for blood spots).'),
  (3, 'Fold in the flour, baking powder and salt.'),
  (4, 'Bake for 25 to 30 minutes until just set.')
) as s(pos, txt);

-- Chocolate chip cookies
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Chocolate chip cookies', 'dessert', 50, 'parev', '{eggs,gluten,soya}', true, false, 30, 15 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Chocolate chip cookies')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('eggs', 15, 'each', null, false, 0),
    ('flour', 2.25, 'kg', 'plain', false, 1),
    ('brown sugar', 1.5975, 'kg', null, false, 2),
    ('sugar', 1.485, 'kg', null, false, 3),
    ('chocolate chips', 2.63, 'kg', null, false, 4),
    ('bicarbonate of soda', 0.0813, 'kg', null, false, 5),
    ('sunflower oil', 1.7, 'l', null, false, 6)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Preheat the oven to 180°C and line trays.'),
  (1, 'Mix the sugars, oil and eggs (checked for blood spots).'),
  (2, 'Stir in the flour and bicarbonate of soda, then the chocolate chips.'),
  (3, 'Roll into balls and space out on the trays.'),
  (4, 'Bake for 10 to 12 minutes.')
) as s(pos, txt);

-- Rocky road
with r as (
  insert into recipe (owner_jsoc_id, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, prep_minutes, cook_minutes)
  select j.id, 'Rocky road', 'dessert', 12, 'parev', '{gluten,soya}', false, false, 20, 0 from jsoc j
  where j.name = 'Leeds JSoc' and not exists (select 1 from recipe x where x.owner_jsoc_id = j.id and x.title = 'Rocky road')
  returning id),
lines as (
  insert into recipe_ingredient (recipe_id, ingredient_id, quantity, unit, note, to_taste, position)
  select r.id, i.id, v.qty, v.unit, v.note, v.to_taste, v.pos from r, (values
    ('dark chocolate', 0.2, 'kg', null, false, 0),
    ('margarine', 0.135, 'kg', null, false, 1),
    ('golden syrup', 30, 'ml', null, false, 2),
    ('digestive biscuits', 0.2, 'kg', 'broken up', false, 3),
    ('marshmallows', 0.1, 'kg', 'check the hechsher: many contain gelatine', false, 4)
  ) as v(name, qty, unit, note, to_taste, pos) join ingredient i on i.name = v.name)
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from r, (values
  (0, 'Melt the chocolate, margarine and syrup together.'),
  (1, 'Stir in the broken biscuits and marshmallows.'),
  (2, 'Press into a lined tray and chill until set, then cut into squares.')
) as s(pos, txt);

-- Method for the existing Roast Potatoes
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from recipe r join jsoc j on j.id = r.owner_jsoc_id, (values
  (0, 'Line trays with greaseproof paper.'),
  (1, 'Wash the potatoes and leave them in a colander to dry.'),
  (2, 'Season with olive oil, salt, pepper, garlic granules, thyme and paprika.'),
  (3, 'Roast for about an hour (90 minutes for a big batch), checking they are not burning.')
) as s(pos, txt)
where j.name = 'Leeds JSoc' and r.title = 'Roast Potatoes'
  and not exists (select 1 from recipe_step x where x.recipe_id = r.id);

-- Method for the existing Sweet potato
insert into recipe_step (recipe_id, position, instruction)
select r.id, s.pos, s.txt from recipe r join jsoc j on j.id = r.owner_jsoc_id, (values
  (0, 'Peel the sweet potatoes and chop finely.'),
  (1, 'Season with olive oil and other seasonings.'),
  (2, 'Roast for about 30 minutes, checking they are not burning.')
) as s(pos, txt)
where j.name = 'Leeds JSoc' and r.title = 'Sweet potato'
  and not exists (select 1 from recipe_step x where x.recipe_id = r.id);
