-- 004: safe calendar time mutation and conflict checking.
-- Apply after 003_custom_categories.sql. No existing data is rewritten.
begin;

-- Existing PlanWise writes Date values as timezone-qualified ISO strings.
-- Ignore malformed/legacy unqualified timestamps when checking cloud overlap;
-- do not guess their timezone. Client still detects valid locally parsed events.
create or replace function public.planwise_event_instant(p_value text)
returns timestamptz language plpgsql stable security invoker set search_path='' as $$
begin
  if p_value is null or p_value !~ '([zZ]|[+-][0-9]{2}:[0-9]{2})$' then return null; end if;
  return p_value::timestamptz;
exception when others then return null;
end $$;
revoke execute on function public.planwise_event_instant(text) from public,anon,authenticated;
grant execute on function public.planwise_event_instant(text) to authenticated,service_role;

create or replace function public.planwise_reschedule_event(
  p_event_id uuid,
  p_expected_start timestamptz,
  p_expected_end timestamptz,
  p_start timestamptz,
  p_end timestamptz,
  p_acknowledged_conflict_ids uuid[] default array[]::uuid[]
)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  old_data jsonb;
  new_data jsonb;
  conflicts jsonb;
  unacknowledged boolean;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_end<=p_start
     or p_expected_start is null or p_expected_end is null then
    raise exception 'Invalid calendar time range';
  end if;
  -- Same per-account lock as 003 categorized event insertion and other time
  -- edits. Concurrent normal calendar writes cannot create an unchecked overlap
  -- between this conflict check and the mutation.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select e.data into old_data from public.planwise_events e
    where e.user_id=uid and e.event_id=p_event_id for update;
  if not found then return jsonb_build_object('status','not_found'); end if;
  -- Comparing the original timestamps prevents a stale browser from silently
  -- moving an event that a second device changed during the gesture.
  if public.planwise_event_instant(old_data->>'start') is distinct from p_expected_start
    or public.planwise_event_instant(old_data->>'end') is distinct from p_expected_end then
    return jsonb_build_object('status','stale');
  end if;
  with possible as (
    select e.event_id,left(coalesce(e.data->>'title','Untitled'),180) as title,
      public.planwise_event_instant(e.data->>'start') as starts_at,
      public.planwise_event_instant(e.data->>'end') as ends_at
    from public.planwise_events e where e.user_id=uid and e.event_id<>p_event_id
  ), overlapping as (
    select * from possible
    where starts_at<ends_at and starts_at<p_end and ends_at>p_start
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',event_id,'title',title,'start',starts_at,'end',ends_at)
                    order by starts_at,event_id),'[]'::jsonb),
    coalesce(bool_or(not coalesce(event_id=any(coalesce(p_acknowledged_conflict_ids,array[]::uuid[])),false)),false)
  into conflicts,unacknowledged from overlapping;
  if unacknowledged then
    return jsonb_build_object('status','conflict','conflicts',conflicts);
  end if;
  -- Preserve the rest of the current row (title, notes, location, priority,
  -- source, etc.); category_id is an independent column and is untouched.
  update public.planwise_events
  set data=data||jsonb_build_object('start',p_start,'end',p_end,'conflict',jsonb_array_length(conflicts)>0),
      updated_at=clock_timestamp()
  where user_id=uid and event_id=p_event_id returning data into new_data;
  return jsonb_build_object('status','saved','start',new_data->'start','end',new_data->'end','conflicts',conflicts);
end $$;
revoke execute on function public.planwise_reschedule_event(uuid,timestamptz,timestamptz,timestamptz,timestamptz,uuid[]) from public,anon,authenticated;
grant execute on function public.planwise_reschedule_event(uuid,timestamptz,timestamptz,timestamptz,timestamptz,uuid[]) to authenticated;
commit;
