-- Starter price book: one UJS-wide estimate per ingredient, so menus show a
-- cost per head from day one. Where Leo's past Shabbat lunch sheets had a price
-- it is used (marked "Leo's sheet"); the rest are typical Tesco/Sainsbury's
-- prices (December 2026), and kosher meat uses kosher butcher prices.
-- Every number here is a starting point: JSocs override them in the Price book.
-- Safe to run twice: existing UJS-wide estimates are replaced.

-- Roughly how much one item weighs (grams), for converting "each" <-> kg.
update ingredient i set grams_each = v.g
from (values
  ('apples', 180), ('butternut squash', 1000), ('burgers', 115), ('carrots', 80),
  ('celery', 40), ('challah', 400), ('cucumber', 350), ('eggs', 60),
  ('fish fingers', 28), ('fresh ginger', 50), ('garlic', 50), ('lemons', 100),
  ('lettuce', 500), ('onions', 150), ('potatoes', 200), ('red onions', 150),
  ('red peppers', 160), ('sausages', 60), ('toast', 40), ('tomatoes', 100),
  ('veggie sausages', 50), ('white cabbage', 900), ('aubergine', 300), ('courgette', 250),
  ('sweet potato', 250), ('parsnips', 120)
) as v(name, g)
where i.name = v.name;

delete from price where jsoc_id is null and supplier_id is null;

insert into price (ingredient_id, jsoc_id, supplier_id, price_gbp, pack_size, pack_unit, source)
select i.id, null, null, v.price, v.pack, v.unit, 'estimate'
from (values
  -- name,                 £ per pack, pack size, unit
  -- Meat and fish (kosher butcher prices)
  ('chicken (cut in eighths)', 7.50, 1,    'kg'),   -- Leo's sheet
  ('chicken thighs',          9.00, 1,    'kg'),
  ('chicken breasts',        13.00, 1,    'kg'),
  ('chicken legs',            6.50, 1,    'kg'),
  ('shin of beef',           17.24, 1,    'kg'),   -- Leo's sheet (chullent meat)
  ('beef mince',             14.00, 1,    'kg'),
  ('soup pack',               6.00, 1,    'kg'),
  ('burgers',                 9.00, 8,    'each'),
  ('sausages',                6.00, 8,    'each'),
  ('chicken stock',           3.00, 400,  'g'),
  ('tuna',                    1.25, 145,  'g'),
  ('fish fingers',            3.00, 20,   'each'),
  ('veggie sausages',         2.50, 6,    'each'),
  -- Bakery
  ('challah',                 2.50, 1,    'each'),
  ('toast',                   1.40, 20,   'each'),
  -- Dairy and chilled
  ('eggs',                    3.25, 12,   'each'),  -- Leo's sheet: about 27p an egg
  ('butter',                  2.20, 250,  'g'),
  ('cheese',                 14.00, 1,    'kg'),   -- kosher cheddar
  ('milk',                    1.65, 2.272,'l'),
  ('margarine',               5.40, 1,    'kg'),   -- Leo's sheet
  -- Vegetables and fruit
  ('potatoes',                1.65, 2.5,  'kg'),   -- Leo's sheet: 66p a kg
  ('new potatoes',            1.20, 1,    'kg'),
  ('onions',                  0.99, 1,    'kg'),   -- Leo's sheet
  ('fried onions',            0.99, 1,    'kg'),
  ('red onions',              1.00, 1,    'kg'),
  ('carrots',                 0.60, 1,    'kg'),
  ('parsnips',                1.00, 1,    'kg'),
  ('sweet potato',            1.50, 1,    'kg'),
  ('butternut squash',        1.10, 1,    'each'),
  ('celery',                  0.75, 450,  'g'),
  ('garlic',                  0.22, 1,    'each'),  -- Leo's sheet
  ('fresh ginger',            0.40, 1,    'each'),
  ('lemons',                  0.20, 1,    'each'),  -- Leo's sheet
  ('tomatoes',                0.16, 1,    'each'),  -- Leo's sheet
  ('cucumber',                0.89, 1,    'each'),  -- Leo's sheet
  ('red peppers',             0.65, 1,    'each'),  -- Leo's sheet
  ('lettuce',                 0.60, 1,    'each'),
  ('mushrooms',               2.50, 1,    'kg'),
  ('courgette',               2.80, 1,    'kg'),
  ('aubergine',               3.00, 1,    'kg'),
  ('green beans',             3.50, 1,    'kg'),
  ('white cabbage',           0.80, 1,    'each'),
  ('spring onions',           0.60, 100,  'g'),
  ('fresh parsley',           0.70, 28,   'g'),
  ('apples',                  0.30, 1,    'each'),
  ('chips',                   1.70, 1.5,  'kg'),
  -- Tins, jars and sauces
  ('chopped tomatoes',        1.08, 1,    'kg'),   -- Leo's sheet
  ('passata',                 0.60, 500,  'g'),
  ('tomato paste',            0.85, 200,  'g'),
  ('baked beans',             0.50, 415,  'g'),
  ('red kidney beans',        2.04, 1,    'kg'),   -- Leo's sheet
  ('cannellini beans',        1.99, 1,    'kg'),   -- Leo's sheet
  ('olives',                  1.50, 250,  'g'),
  ('bbq sauce',               5.20, 1,    'kg'),   -- Leo's sheet
  ('nando''s sauce',          7.00, 1,    'kg'),   -- Leo's sheet
  ('soy sauce',               1.50, 250,  'ml'),
  ('mayonnaise',              1.50, 500,  'g'),
  ('mustard',                 1.00, 180,  'g'),
  ('honey',                   2.50, 1,    'kg'),   -- Leo's sheet
  ('golden syrup',            1.60, 454,  'g'),
  ('lemon juice',             0.70, 250,  'ml'),
  ('vegetable stock',         1.20, 1,    'l'),    -- made up from cubes
  -- Dry goods
  ('rice',                    2.00, 1,    'kg'),
  ('pasta',                   1.00, 1,    'kg'),
  ('spaghetti',               1.00, 1,    'kg'),
  ('cous cous',               2.40, 1,    'kg'),   -- Leo's sheet
  ('pearl barley',            2.20, 1,    'kg'),   -- Leo's sheet
  ('oats',                    1.00, 1,    'kg'),
  ('flour',                   0.90, 1.5,  'kg'),
  ('plain flour',             0.90, 1.5,  'kg'),
  ('self-raising flour',      0.90, 1.5,  'kg'),
  ('gluten-free flour',       1.80, 1,    'kg'),
  ('matzo meal',              2.50, 400,  'g'),
  ('sugar',                   1.00, 1,    'kg'),   -- Leo's sheet
  ('caster sugar',            1.25, 1,    'kg'),
  ('brown sugar',             1.60, 1,    'kg'),
  ('demerara sugar',          1.80, 1,    'kg'),
  ('cocoa powder',            7.40, 1,    'kg'),   -- Leo's sheet
  ('dark chocolate',          1.00, 100,  'g'),
  ('chocolate chips',         1.50, 100,  'g'),
  ('digestive biscuits',      0.95, 400,  'g'),
  ('marshmallows',            2.50, 200,  'g'),   -- kosher brands cost more
  ('baking powder',           1.00, 170,  'g'),
  ('bicarbonate of soda',     0.90, 200,  'g'),
  ('yeast',                   0.95, 100,  'g'),
  ('salt',                    0.65, 750,  'g'),
  -- Oils
  ('olive oil',               7.50, 1,    'l'),
  ('oil',                     5.50, 3,    'l'),
  ('sunflower oil',           2.00, 1,    'l'),
  ('sesame oil',              2.50, 150,  'ml'),
  -- Herbs and spices
  ('black pepper',            1.20, 100,  'g'),
  ('cinnamon',                1.00, 40,   'g'),
  ('paprika',                 1.00, 50,   'g'),
  ('dried basil',             1.00, 15,   'g'),
  ('dried thyme',             1.00, 15,   'g'),
  ('garam masala',            1.20, 100,  'g'),
  ('ground turmeric',         1.00, 50,   'g'),
  ('mild curry powder',       1.20, 100,  'g'),
  ('garlic granules',         1.00, 50,   'g'),
  -- Drinks
  ('grape juice',             4.66, 1,    'l'),    -- Leo's sheet
  ('water',                   0.00, 1,    'l')
) as v(name, price, pack, unit)
join ingredient i on i.name = v.name;
