begin;
-- Use server save time, never the client-supplied drive timestamp.
alter table public.drive_sessions drop constraint one_recording,
  add column replay_expires_at timestamptz,
  add column report_expires_at timestamptz;
update public.drive_sessions set
  replay_expires_at = saved_at + interval '168 hours',
  report_expires_at = saved_at + interval '360 hours';
alter table public.drive_sessions
  alter column report_expires_at set not null,
  add constraint replay_state check (
    (replay_expires_at is null and replay is null and replay_path is null or
     replay_expires_at is not null and (replay is null) <> (replay_path is null))
    and (replay_path is null or split_part(replay_path,'/',1)=owner_id::text)
  );

create function public.set_drive_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.replay_expires_at := new.saved_at + interval '168 hours';
  new.report_expires_at := new.saved_at + interval '360 hours';
  return new;
end;
$$;
create trigger drive_expiry before insert on public.drive_sessions
  for each row execute function public.set_drive_expiry();

-- save_drive serializes inserts per account. Keep the reports when a replay
-- falls out of the newest three. The Storage worker collects detached files.
create function public.trim_drive_replays() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.drive_sessions set replay=null,replay_path=null,replay_expires_at=null
  where owner_id=new.owner_id and replay_expires_at is not null and started_ms in (
    select started_ms from public.drive_sessions where owner_id=new.owner_id
    order by saved_at desc,started_ms desc offset 3
  );
  return null;
end;
$$;
create trigger trim_replays after insert on public.drive_sessions
  for each row execute function public.trim_drive_replays();

update public.drive_sessions set replay=null,replay_path=null,replay_expires_at=null
where (owner_id,started_ms) in (
  select owner_id,started_ms from (
    select owner_id,started_ms,row_number() over
      (partition by owner_id order by saved_at desc,started_ms desc) as position
    from public.drive_sessions
  ) ranked where position > 3
);

alter policy read_own on public.drive_sessions
  using (owner_id=(select auth.uid()) and report_expires_at > now());
alter policy read_saved_replays on storage.objects
  using (bucket_id='replays' and exists (
    select 1 from public.drive_sessions d where d.owner_id=(select auth.uid())
      and d.replay_path=name and d.replay_expires_at > now()
  ));

create index drive_report_expiry on public.drive_sessions(report_expires_at);
create index drive_replay_expiry on public.drive_sessions(replay_expires_at)
  where replay_expires_at is not null;
create function public.expire_drives() returns void
language sql set search_path = '' as $$
  delete from public.drive_sessions where report_expires_at <= now();
  update public.drive_sessions set replay=null,replay_path=null,replay_expires_at=null
    where replay_expires_at <= now();
$$;
revoke all on function public.expire_drives() from public,anon,authenticated;
select public.expire_drives();
select cron.schedule('expire-drives','12 * * * *','select public.expire_drives()');
commit;
