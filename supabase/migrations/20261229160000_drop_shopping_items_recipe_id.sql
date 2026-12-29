-- Items added by the old app version after recipe_ids was introduced only have recipe_id.
update public.shopping_items
set recipe_ids = array[recipe_id]
where recipe_id is not null and recipe_ids = '{}';

alter table public.shopping_items
  drop column recipe_id;
