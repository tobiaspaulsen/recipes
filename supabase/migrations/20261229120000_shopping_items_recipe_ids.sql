-- An item can come from several dinners. recipe_id is dropped in a later migration, once no installed app reads it.
-- Array elements can't have foreign keys, so ids of deleted recipes stay.
alter table public.shopping_items
  add column recipe_ids uuid[] not null default '{}';

update public.shopping_items
set recipe_ids = array[recipe_id]
where recipe_id is not null;
