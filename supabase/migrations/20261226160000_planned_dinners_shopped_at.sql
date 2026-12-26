-- When the ingredients were put on the shopping list, so shopping again later only covers dinners added since.
alter table public.planned_dinners
  add column shopped_at timestamptz;
