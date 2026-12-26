create table public.planned_dinners (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null unique references public.recipes (id) on delete cascade,
  servings integer not null check (servings > 0),
  created_at timestamptz not null default now()
);

alter table public.planned_dinners enable row level security;

grant select, insert, update, delete on public.planned_dinners to authenticated;

-- Sign-ups are disabled, so "authenticated" means one of the accounts created by hand.
create policy "logged in users share the dinner plan" on public.planned_dinners
  for all to authenticated using (true) with check (true);

alter publication supabase_realtime add table public.planned_dinners;

-- dinner_suggestions is dropped in a later migration, since phones still running the old version read it.
insert into public.planned_dinners (recipe_id, servings, created_at)
select suggestion.recipe_id, recipe.servings, suggestion.created_at
from public.dinner_suggestions suggestion
join public.recipes recipe on recipe.id = suggestion.recipe_id;
