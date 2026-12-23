begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('replays','replays',false,12582912,array['application/gzip']);

alter table public.drive_sessions
  alter column replay drop not null,
  add column replay_path text unique,
  add constraint one_recording check (
    (replay is null) <> (replay_path is null) and
    (replay_path is null or split_part(replay_path,'/',1) = owner_id::text)
  );

-- Service-owned uploads allow auth user deletion. Revoking a session immediately
-- revokes downloads, including during the delay before orphan collection.
create policy read_saved_replays on storage.objects for select to authenticated
using (bucket_id='replays' and exists (
  select 1 from public.drive_sessions d where d.owner_id=(select auth.uid()) and d.replay_path=name
));

-- Keep the original RPC for already-open clients until they refresh.
create or replace function public.save_drive(expected_owner uuid, summary jsonb, recording text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  stored boolean := right(recording,8) = '.json.gz';
begin
  if account is null or expected_owner is distinct from account then
    raise exception 'Sign in to the original account' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account::text, 0));
  if stored and not exists (
    select 1 from storage.objects where bucket_id='replays' and name=recording
      and split_part(name,'/',1)=account::text and created_at > now()-interval '30 minutes'
  ) then raise exception 'Invalid upload'; end if;
  insert into public.drive_sessions(owner_id, started_ms, report, replay, replay_path)
    values (account, (summary->>'when')::bigint, summary - 'frames',
      case when not stored then recording end, case when stored then recording end)
    on conflict (owner_id, started_ms) do nothing;
  delete from public.drive_sessions where owner_id = account and started_ms in (
    select started_ms from public.drive_sessions where owner_id = account
    order by saved_at desc, started_ms desc offset 10
  );
end;
$$;

delete from public.drive_sessions where (owner_id,started_ms) in (
  select owner_id,started_ms from (
    select owner_id,started_ms,row_number() over
      (partition by owner_id order by saved_at desc, started_ms desc) as position
    from public.drive_sessions
  ) ranked where position > 10
);

-- Never delete storage.objects rows directly. Return expired paths to the
-- Storage API worker. The grace period exceeds the upload attachment window.
create function public.stale_replays() returns setof text
language sql security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id='replays'
    and o.created_at < now()-interval '1 hour'
    and not exists(select 1 from public.drive_sessions d where d.replay_path=o.name)
  order by o.created_at limit 500
$$;
revoke all on function public.stale_replays() from public,anon,authenticated;
grant execute on function public.stale_replays() to service_role;
commit;
