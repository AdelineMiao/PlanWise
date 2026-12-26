-- 003: per-account, user-editable calendar categories.
-- Run after 001_cloud_accounts.sql and 002_owner_admin_dashboard.sql.
-- Existing calendar items are retained and start Uncategorized.
begin;
create table if not exists public.planwise_categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null default gen_random_uuid(),
  name text not null check(char_length(name) between 1 and 40 and name=btrim(name) and lower(name) not in ('uncategorized','未分类')),
  name_key text generated always as (lower(regexp_replace(btrim(name),'[[:space:]]+',' ','g'))) stored,
  color text not null default '#8974D5' check(color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  primary key (user_id,category_id),
  unique (user_id,name_key)
);
alter table public.planwise_categories enable row level security;
revoke all on public.planwise_categories from public,anon,authenticated;
grant select,insert,update,delete on public.planwise_categories to authenticated,service_role;
drop policy if exists planwise_categories_own on public.planwise_categories;
create policy planwise_categories_own on public.planwise_categories for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
alter table public.planwise_events add column if not exists category_id uuid;
-- Composite FK protects against cross-account category assignment. Deleting a
-- category leaves its calendar items intact and clears only the category ID.
do $$
begin
  if not exists(select 1 from pg_constraint where conname='planwise_events_category_fk' and conrelid='public.planwise_events'::regclass) then
    alter table public.planwise_events add constraint planwise_events_category_fk
      foreign key(user_id,category_id) references public.planwise_categories(user_id,category_id)
      on delete set null (category_id);
  end if;
end $$;
create index if not exists planwise_events_category_idx on public.planwise_events(user_id,category_id);

-- Atomic write: manually chosen ID or AI-proposed label + event(s).
-- Uses invoker privileges and auth.uid() (not a caller-supplied user ID).
-- No model output is interpreted as SQL. No existing name/color is overwritten.
create or replace function public.planwise_insert_categorized_events(p_events jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  event jsonb; eid uuid; cid uuid; label text; label_key text;
  actual_name text; total integer; new_count integer := 0;
  output jsonb := '[]'::jsonb;
  palette text[] := array['#8974D5','#5D9CA7','#D9926F','#6F9D79','#C076A0','#6488CB','#B19B50','#7891A8','#A67BC1','#D27A83'];
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_events is null or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>100 then
    raise exception 'Expected up to 100 calendar items';
  end if;
  -- Serialize categorized inserts for this account (different accounts remain independent).
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select count(*) into total from public.planwise_categories c where c.user_id=uid;
  for event in select value from jsonb_array_elements(p_events)
  loop
    if jsonb_typeof(event)<>'object' then raise exception 'Invalid calendar item'; end if;
    eid := (event->>'id')::uuid;
    cid := null;
    actual_name := null;
    label := regexp_replace(btrim(coalesce(event->>'categoryName','')),'[[:space:]]+',' ','g');
    label_key := lower(label);
    if coalesce(event->>'categoryId','')<>'' then
      select c.category_id,c.name into cid,actual_name from public.planwise_categories c
      where c.user_id=uid and c.category_id=(event->>'categoryId')::uuid;
      if cid is null then raise exception 'Selected category is unavailable'; end if;
    elsif char_length(label) between 1 and 40 and label_key not in ('uncategorized','未分类') then
      select c.category_id,c.name into cid,actual_name from public.planwise_categories c
      where c.user_id=uid and c.name_key=label_key;
      -- At most four NEW AI labels per batch, and at most 60 total for automatic
      -- creation. Excess suggestions are saved Uncategorized, not discarded.
      if cid is null and total<60 and new_count<4 then
        insert into public.planwise_categories(user_id,name,color)
        values(uid,label,palette[1+(total % array_length(palette,1))])
        on conflict(user_id,name_key) do nothing returning category_id,name into cid,actual_name;
        if cid is null then
          select c.category_id,c.name into cid,actual_name from public.planwise_categories c
          where c.user_id=uid and c.name_key=label_key;
        else
          total:=total+1;new_count:=new_count+1;
        end if;
      end if;
    end if;
    insert into public.planwise_events(user_id,event_id,data,category_id)
      values(uid,eid,event-'categoryId'-'categoryName',cid);
    output:=output||jsonb_build_array(jsonb_build_object('event_id',eid,'category_id',cid,'category_name',actual_name));
  end loop;
  return output;
end $$;
revoke execute on function public.planwise_insert_categorized_events(jsonb) from public,anon,authenticated;
grant execute on function public.planwise_insert_categorized_events(jsonb) to authenticated;
commit;
