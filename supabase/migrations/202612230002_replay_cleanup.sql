begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- A random, single-purpose worker credential. No service key in cron or Vault.
select vault.create_secret(gen_random_uuid()::text, 'replay_worker_token');

create function public.replay_worker_authorized(token text) returns boolean
language sql security definer set search_path = '' as $$
  select exists(select 1 from vault.decrypted_secrets
    where name='replay_worker_token' and decrypted_secret=token)
$$;
revoke all on function public.replay_worker_authorized(text) from public,anon,authenticated;
grant execute on function public.replay_worker_authorized(text) to service_role;

-- The deployment script sets the URL after the worker is live.
select cron.schedule('collect-replays', '17 * * * *', $job$
  select net.http_post(
    url := endpoint.decrypted_secret,
    headers := jsonb_build_object('Content-Type','application/json','X-Replay-Worker',token.decrypted_secret),
    body := '{}'::jsonb, timeout_milliseconds := 60000
  ) from vault.decrypted_secrets endpoint, vault.decrypted_secrets token
  where endpoint.name='replay_worker_url' and token.name='replay_worker_token'
$job$);
commit;
