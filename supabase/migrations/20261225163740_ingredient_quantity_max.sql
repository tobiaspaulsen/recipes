-- Upper end of an amount given as a range, such as "2–3 ss". quantity holds the lower end.
alter table public.ingredients
  add column quantity_max numeric,
  add constraint ingredients_quantity_max_check
    check (quantity_max is null or (quantity is not null and quantity_max > quantity));
