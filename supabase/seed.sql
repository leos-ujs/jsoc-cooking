-- Pilot JSocs (plus York, Bristol and Sheffield for the demo) and a few starter ingredients. Prices come later (week 3) from real receipts.
insert into jsoc (name, university, city) values
  ('Leeds JSoc', 'University of Leeds', 'Leeds'),
  ('Cambridge JSoc', 'University of Cambridge', 'Cambridge'),
  ('Birmingham JSoc', 'University of Birmingham', 'Birmingham'),
  ('Warwick JSoc', 'University of Warwick', 'Coventry'),
  ('York JSoc', 'University of York', 'York'),
  ('Bristol JSoc', 'University of Bristol', 'Bristol'),
  ('Sheffield JSoc', 'University of Sheffield', 'Sheffield')
on conflict (name) do nothing;

insert into ingredient (name, default_unit, aisle, kashrut, allergens, is_vegetarian, is_vegan, needs_hechsher) values
  ('chicken thighs',  'g',    'meat',      'meat',  '{}',          false, false, true),
  ('challah',         'each', 'bakery',    'parev', '{gluten,eggs}', true, false, true),
  ('potatoes',        'g',    'produce',   'parev', '{}',          true,  true,  false),
  ('onions',          'each', 'produce',   'parev', '{}',          true,  true,  false),
  ('olive oil',       'ml',   'dry goods', 'parev', '{}',          true,  true,  true),
  ('plain flour',     'g',    'dry goods', 'parev', '{gluten}',    true,  true,  true),
  ('eggs',            'each', 'chilled',   'parev', '{eggs}',      true,  false, false),
  ('grape juice',     'ml',   'drinks',    'parev', '{}',          true,  true,  true);
