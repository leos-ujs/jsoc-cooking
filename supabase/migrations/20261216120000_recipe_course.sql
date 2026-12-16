-- Every recipe is a starter/soup, main, side or dessert, so menus can be built
-- course by course. Existing recipes are filled in, then the column is required.
create type course_type as enum ('starter', 'main', 'side', 'dessert');

alter table recipe add column course course_type;

update recipe set course = 'side'
where title in ('Cous cous', 'Potato wedges', 'Roast Potatoes', 'Rice', 'Chips', 'Fried onions',
                'Green beans', 'Sweet potato', 'Carrots and parsnips', 'Salad');
update recipe set course = 'main' where course is null;

alter table recipe alter column course set not null;
create index on recipe (course);
