-- Server-only Oura authorization, never exposed through the browser Supabase client.
begin;
create table if not exists public.planwise_oura_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_hash text,
  state_expires_at timestamptz,
  token_cipher text,
  expires_at timestamptz,
  operation_id uuid,
  operation_until timestamptz,
  connected_at timestamptz
);
alter table public.planwise_oura_connections enable row level security;
revoke all on public.planwise_oura_connections from public, anon, authenticated;
grant select, insert, update, delete on public.planwise_oura_connections to service_role;
-- No client policies. No health measurements are persisted by this integration.
commit;
