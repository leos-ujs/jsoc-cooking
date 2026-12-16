-- Shops, meal extras and their prices. Safe to run twice.

-- 1. UJS-wide supermarkets every JSoc can pick from.
insert into supplier (jsoc_id, name, type)
select null, v.name, 'supermarket'
from (values ('Tesco'), ('Sainsbury''s'), ('Asda'), ('Morrisons'), ('Lidl'), ('Aldi')) as v(name)
where not exists (select 1 from supplier s where s.jsoc_id is null and s.name = v.name);

-- 2. Leeds JSoc's own shops, from Leo's past FND sheets.
insert into supplier (jsoc_id, name, type, city)
select j.id, v.name, v.type::supplier_type, 'Leeds'
from jsoc j, (values
  ('Gourmet', 'butcher'),
  ('Street Lane Bakery', 'bakery'),
  ('Grapevine', 'other')
) as v(name, type)
where j.name = 'Leeds JSoc'
  and not exists (select 1 from supplier s where s.jsoc_id = j.id and s.name = v.name);

-- 3. Extras as ingredients, so the price book prices them like anything else.
insert into ingredient (name, default_unit, aisle, kashrut, is_vegetarian, is_vegan, needs_hechsher, kind, grams_each)
select v.name, v.unit, v.aisle, 'parev', true, true, v.hechsher, v.kind::shopping_kind, v.g
from (values
  ('soft drinks',        'l',    'drinks',      false, 'drinks',      null::numeric),
  ('paper plates',       'each', 'disposables', false, 'disposables', null),
  ('plastic cutlery sets','each','disposables', false, 'disposables', null),
  ('cups',               'each', 'disposables', false, 'disposables', null),
  ('napkins',            'each', 'disposables', false, 'disposables', null),
  ('bin bags',           'each', 'disposables', false, 'disposables', null)
) as v(name, unit, aisle, hechsher, kind, g)
where not exists (select 1 from ingredient i where i.name = v.name);

update ingredient set kind = 'kiddush', aisle = 'bakery' where name = 'challah';
update ingredient set kind = 'kiddush', aisle = 'drinks' where name = 'grape juice';

insert into price (ingredient_id, jsoc_id, supplier_id, price_gbp, pack_size, pack_unit, source)
select i.id, null, null, v.price, v.pack, v.unit, 'estimate'
from (values
  ('soft drinks',          1.50, 2,   'l'),
  ('paper plates',         3.00, 50,  'each'),
  ('plastic cutlery sets', 4.00, 50,  'each'),
  ('cups',                 1.50, 50,  'each'),
  ('napkins',              1.50, 100, 'each'),
  ('bin bags',             1.50, 20,  'each')
) as v(name, price, pack, unit)
join ingredient i on i.name = v.name
where not exists (select 1 from price p where p.ingredient_id = i.id and p.jsoc_id is null and p.supplier_id is null);

-- 4. UJS default extras per person. Challah: about one loaf per 8 people.
--    Grape juice: 50 ml a head (Leo's Shabbat lunch sheet).
delete from event_extra_template where jsoc_id is null;
insert into event_extra_template (jsoc_id, label, kind, per_person, unit, ingredient_id, position)
select null, v.name, v.kind::shopping_kind, v.pp, v.unit, i.id, v.pos
from (values
  ('challah',              'kiddush',     0.125, 'each', 1),
  ('grape juice',          'kiddush',     0.05,  'l',    2),
  ('soft drinks',          'drinks',      0.4,   'l',    3),
  ('paper plates',         'disposables', 3,     'each', 4),
  ('plastic cutlery sets', 'disposables', 1,     'each', 5),
  ('cups',                 'disposables', 2,     'each', 6),
  ('napkins',              'disposables', 2,     'each', 7),
  ('bin bags',             'disposables', 0.05,  'each', 8)
) as v(name, kind, pp, unit, pos)
join ingredient i on i.name = v.name;
