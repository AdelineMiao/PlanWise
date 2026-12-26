-- Run in the Supabase SQL editor before deploying the new PlanWise branch.
-- This migration creates new tables; it does not touch the old browser-only demo.
begin;

create table if not exists public.planwise_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create table if not exists public.planwise_journal (
  user_id uuid not null references auth.users(id) on delete cascade,
  journal_date date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, journal_date)
);
create table if not exists public.planwise_entitlements (
  source_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('premium','lifetime')),
  active boolean not null default false,
  live_mode boolean not null,
  valid_until timestamptz,
  stripe_customer_id text,
  updated_at timestamptz not null default now()
);
create index if not exists planwise_entitlements_user_idx
  on public.planwise_entitlements (user_id, live_mode, active);

create table if not exists public.planwise_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (user_id, usage_day)
);

alter table public.planwise_events enable row level security;
alter table public.planwise_journal enable row level security;
alter table public.planwise_entitlements enable row level security;
alter table public.planwise_ai_usage enable row level security;

revoke all on public.planwise_events, public.planwise_journal, public.planwise_entitlements, public.planwise_ai_usage from public, anon, authenticated;
grant select, insert, update, delete on public.planwise_events, public.planwise_journal to authenticated;
grant select, insert, update, delete on public.planwise_events, public.planwise_journal, public.planwise_entitlements, public.planwise_ai_usage to service_role;

drop policy if exists planwise_events_own on public.planwise_events;
create policy planwise_events_own on public.planwise_events
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists planwise_journal_own on public.planwise_journal;
create policy planwise_journal_own on public.planwise_journal
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Only the backend may write/read billing records or consume quota.
-- Atomic daily per-user quota; concurrent requests cannot bypass the limit.
create or replace function public.planwise_consume_ai_quota(p_user_id uuid, p_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare accepted integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 10000 then
    raise exception 'Invalid quota limit';
  end if;
  insert into public.planwise_ai_usage(user_id, usage_day, requests)
    values (p_user_id, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, usage_day) do update
    set requests = public.planwise_ai_usage.requests + 1
    where public.planwise_ai_usage.requests < p_limit
  returning 1 into accepted;
  return coalesce(accepted, 0) = 1;
end;
$$;
revoke execute on function public.planwise_consume_ai_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.planwise_consume_ai_quota(uuid, integer) to service_role;
commit;
