-- Daily habits and check-ins; account-scoped and independent from calendar/journal.
begin;
create table if not exists public.planwise_habits (
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  minutes integer not null check (minutes between 5 and 120),
  started_on date not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(user_id, habit_id)
);
create unique index if not exists planwise_habits_active_name
  on public.planwise_habits(user_id, lower(btrim(name))) where not archived;
create table if not exists public.planwise_habit_checkins (
  user_id uuid not null,
  habit_id uuid not null,
  day date not null,
  primary key(user_id, habit_id, day),
  foreign key(user_id, habit_id) references public.planwise_habits(user_id, habit_id) on delete cascade
);
alter table public.planwise_habits enable row level security;
alter table public.planwise_habit_checkins enable row level security;
revoke all on public.planwise_habits, public.planwise_habit_checkins from public, anon, authenticated;
grant select, insert, update on public.planwise_habits to authenticated;
grant select, insert, delete on public.planwise_habit_checkins to authenticated;
grant all on public.planwise_habits, public.planwise_habit_checkins to service_role;
drop policy if exists planwise_habits_own on public.planwise_habits;
create policy planwise_habits_own on public.planwise_habits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists planwise_habit_checkins_own on public.planwise_habit_checkins;
create policy planwise_habit_checkins_own on public.planwise_habit_checkins for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (
    select 1 from public.planwise_habits h where h.user_id = planwise_habit_checkins.user_id
      and h.habit_id = planwise_habit_checkins.habit_id and not h.archived
      and planwise_habit_checkins.day >= h.started_on
      and planwise_habit_checkins.day <= (now() at time zone 'utc')::date + 1
  ));
commit;
