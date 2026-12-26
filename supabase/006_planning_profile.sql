-- Account-scoped, manually supplied planning preferences (no Oura measurements).
begin;
create table if not exists public.planwise_planning_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  goals text not null default '' check (char_length(goals) <= 1500),
  deadlines text not null default '' check (char_length(deadlines) <= 1500),
  routine text not null default '' check (char_length(routine) <= 1500),
  updated_at timestamptz not null default now()
);
alter table public.planwise_planning_profiles enable row level security;
revoke all on public.planwise_planning_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.planwise_planning_profiles to service_role;
commit;
