-- Owner-only administrative analytics. Run after 001_cloud_accounts.sql.
-- No existing user data is deleted or rewritten.
begin;

create table if not exists public.planwise_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_day date not null,
  last_seen_at timestamptz not null default now(),
  primary key (user_id, activity_day)
);
create index if not exists planwise_activity_day_idx on public.planwise_activity_days(activity_day);
create index if not exists planwise_ai_usage_day_idx on public.planwise_ai_usage(usage_day);
alter table public.planwise_activity_days enable row level security;
revoke all on public.planwise_activity_days from public, anon, authenticated;
grant select, insert, update, delete on public.planwise_activity_days to service_role;

-- Counts users who opened the authenticated app or consumed an AI quota.
-- Dates are UTC. Earlier AI usage is included; app-open tracking starts at deployment.
create or replace function public.planwise_admin_overview(p_live_mode boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select (now() at time zone 'utc')::date as today
  ), active_days as (
    select user_id, activity_day as day from public.planwise_activity_days
    union
    select user_id, usage_day as day from public.planwise_ai_usage where requests > 0
  ), member_plan as (
    select user_id, max(case when plan = 'lifetime' then 2 else 1 end) as plan_rank
    from public.planwise_entitlements
    where active and live_mode = p_live_mode and (valid_until is null or valid_until > now())
    group by user_id
  ), user_stats as (
    select count(*) as total_users,
      count(*) filter(where u.email_confirmed_at is not null) as verified_users,
      count(*) filter(where (u.created_at at time zone 'utc')::date = b.today) as new_today,
      count(*) filter(where (u.created_at at time zone 'utc')::date between b.today-6 and b.today) as new_7d,
      count(*) filter(where coalesce(m.plan_rank,0)=0) as basic,
      count(*) filter(where m.plan_rank=1) as premium,
      count(*) filter(where m.plan_rank=2) as lifetime
    from auth.users u cross join bounds b left join member_plan m on m.user_id=u.id
  ), activity_stats as (
    select count(distinct user_id) filter(where day = b.today) as dau,
      count(distinct user_id) filter(where day between b.today-6 and b.today) as wau,
      count(distinct user_id) filter(where day between b.today-29 and b.today) as mau
    from active_days cross join bounds b
  ), usage_stats as (
    select coalesce(sum(requests) filter(where usage_day=b.today),0) as ai_today,
      coalesce(sum(requests) filter(where usage_day between b.today-6 and b.today),0) as ai_7d,
      coalesce(sum(requests) filter(where usage_day between b.today-29 and b.today),0) as ai_30d,
      coalesce(sum(requests),0) as ai_all
    from public.planwise_ai_usage cross join bounds b
  ), dates as (
    select b.today - s.n as day from bounds b cross join generate_series(0,29) as s(n)
  ), daily_activity as (
    select day,count(*) as active_users from active_days where day >= (select today-29 from bounds) group by day
  ), daily_usage as (
    select usage_day as day,coalesce(sum(requests),0) as ai_requests
    from public.planwise_ai_usage where usage_day >= (select today-29 from bounds) group by usage_day
  ), daily_signups as (
    select (created_at at time zone 'utc')::date as day,count(*) as signups
    from auth.users where (created_at at time zone 'utc')::date >= (select today-29 from bounds) group by 1
  ), daily as (
    select d.day,coalesce(a.active_users,0) as active_users,coalesce(q.ai_requests,0) as ai_requests,
      coalesce(s.signups,0) as signups
    from dates d left join daily_activity a using(day) left join daily_usage q using(day) left join daily_signups s using(day)
  )
  select jsonb_build_object(
    'today',(select today from bounds),
    'test_mode',not p_live_mode,
    'users',to_jsonb(u),'activity',to_jsonb(a),'ai',to_jsonb(q),
    'daily',(select coalesce(jsonb_agg(to_jsonb(d) order by d.day),'[]'::jsonb) from daily d),
    'activity_tracking_since',(select min(activity_day) from public.planwise_activity_days)
  ) from user_stats u cross join activity_stats a cross join usage_stats q;
$$;
revoke execute on function public.planwise_admin_overview(boolean) from public, anon, authenticated;
grant execute on function public.planwise_admin_overview(boolean) to service_role;

-- Read-only, paginated metadata. Intentionally returns no passwords, auth tokens,
-- journal text, event text, raw metadata blobs or payment card information.
create or replace function public.planwise_admin_users(
  p_live_mode boolean, p_query text, p_plan text, p_sort text, p_page integer, p_page_size integer
) returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select (now() at time zone 'utc')::date as today,
      greatest(1,least(coalesce(p_page_size,25),100)) as page_size,
      greatest(1,least(coalesce(p_page,1),100000)) as page
  ), members as (
    select user_id,max(case when plan='lifetime' then 2 else 1 end) as plan_rank
    from public.planwise_entitlements where active and live_mode=p_live_mode
      and (valid_until is null or valid_until>now()) group by user_id
  ), usage as (
    select user_id,coalesce(sum(requests) filter(where usage_day=b.today),0) as ai_today,
      coalesce(sum(requests) filter(where usage_day between b.today-6 and b.today),0) as ai_7d,
      coalesce(sum(requests) filter(where usage_day between b.today-29 and b.today),0) as ai_30d,
      coalesce(sum(requests),0) as ai_total
    from public.planwise_ai_usage cross join bounds b group by user_id
  ), activity as (
    select user_id,max(day) as last_active_day from (
      select user_id,activity_day as day from public.planwise_activity_days
      union all
      select user_id,usage_day as day from public.planwise_ai_usage where requests>0
    ) a group by user_id
  ), records as (
    select u.id as user_id,u.email,
      left(coalesce(u.raw_user_meta_data->>'firstName',''),120) as first_name,
      left(coalesce(u.raw_user_meta_data->>'lastName',''),120) as last_name,
      u.created_at,u.last_sign_in_at,(u.email_confirmed_at is not null) as email_verified,
      case coalesce(m.plan_rank,0) when 2 then 'lifetime' when 1 then 'premium' else 'basic' end as membership,
      a.last_active_day,coalesce(q.ai_today,0) as ai_today,coalesce(q.ai_7d,0) as ai_7d,
      coalesce(q.ai_30d,0) as ai_30d,coalesce(q.ai_total,0) as ai_total
    from auth.users u left join members m on m.user_id=u.id left join usage q on q.user_id=u.id
      left join activity a on a.user_id=u.id
  ), filtered as (
    select * from records r where
      (coalesce(p_plan,'all')='all' or r.membership=p_plan)
      and (coalesce(p_query,'')='' or concat_ws(' ',r.email,r.user_id::text,r.first_name,r.last_name) ilike '%'||left(p_query,120)||'%')
  ), ranked as (
    select *,row_number() over(order by
      case when p_sort='ai' then ai_30d end desc nulls last,
      case when p_sort='active' then last_active_day end desc nulls last,
      created_at desc nulls last,user_id) as rank_no
    from filtered
  ), page_rows as (
    select r.* from ranked r cross join bounds b where r.rank_no between (b.page-1)*b.page_size+1 and b.page*b.page_size
  )
  select jsonb_build_object('total',(select count(*) from filtered),'page',b.page,'page_size',b.page_size,
    'users',(select coalesce(jsonb_agg(to_jsonb(r)-'rank_no' order by r.rank_no),'[]'::jsonb) from page_rows r))
  from bounds b;
$$;
revoke execute on function public.planwise_admin_users(boolean,text,text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.planwise_admin_users(boolean,text,text,text,integer,integer) to service_role;

-- Payment sources are restricted to PlanWise-owned cloud entitlement records in
-- the current Stripe mode. Stripe itself provides canonical payment/invoice data.
create or replace function public.planwise_admin_billing_sources(p_live_mode boolean,p_page integer,p_page_size integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select greatest(1,least(coalesce(p_page_size,10),20)) as page_size,
      greatest(1,least(coalesce(p_page,1),100000)) as page
  ), records as (
    select e.source_id,e.user_id,e.plan,e.active,e.valid_until,e.updated_at,u.email
    from public.planwise_entitlements e join auth.users u on u.id=e.user_id where e.live_mode=p_live_mode
  ), ranked as (
    select *,row_number() over(order by updated_at desc,source_id) as rank_no from records
  ), page_rows as (
    select r.* from ranked r cross join bounds b where r.rank_no between (b.page-1)*b.page_size+1 and b.page*b.page_size
  )
  select jsonb_build_object('total',(select count(*) from records),'page',b.page,'page_size',b.page_size,
    'sources',(select coalesce(jsonb_agg(to_jsonb(r)-'rank_no' order by rank_no),'[]'::jsonb) from page_rows r))
  from bounds b;
$$;
revoke execute on function public.planwise_admin_billing_sources(boolean,integer,integer) from public, anon, authenticated;
grant execute on function public.planwise_admin_billing_sources(boolean,integer,integer) to service_role;
commit;
