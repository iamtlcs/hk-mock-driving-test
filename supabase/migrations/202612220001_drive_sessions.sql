begin;
create table public.drive_sessions (
  owner_id uuid not null references auth.users(id) on delete cascade,
  started_ms bigint not null,
  saved_at timestamptz not null default clock_timestamp(),
  report jsonb not null check (jsonb_typeof(report) = 'object' and octet_length(report::text) <= 1048576),
  replay text not null check (octet_length(replay) between 1 and 16777216),
  primary key (owner_id, started_ms)
);
create index drive_sessions_recent on public.drive_sessions(owner_id, saved_at desc, started_ms desc);
alter table public.drive_sessions enable row level security;
revoke all on public.drive_sessions from public, anon, authenticated;
grant select on public.drive_sessions to authenticated;
create policy read_own on public.drive_sessions for select to authenticated
  using (owner_id = (select auth.uid()));

-- Serialize concurrent saves per account. Only this function can insert from the app.
create function public.save_drive(expected_owner uuid, summary jsonb, recording text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
begin
  if account is null or expected_owner is distinct from account then
    raise exception 'Sign in to the original account' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account::text, 0));
  insert into public.drive_sessions(owner_id, started_ms, report, replay)
    values (account, (summary->>'when')::bigint, summary - 'frames', recording)
    on conflict (owner_id, started_ms) do nothing;
  delete from public.drive_sessions where owner_id = account and started_ms in (
    select started_ms from public.drive_sessions where owner_id = account
    order by saved_at desc, started_ms desc offset 20
  );
end;
$$;
revoke all on function public.save_drive(uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.save_drive(uuid,jsonb,text) to authenticated;
commit;
