// Configure the linked project only. Keep the worker token inside Postgres.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim()
if (!/^[a-z0-9]{20}$/.test(ref)) throw Error('Check the Supabase project link')
const suffix = process.argv.includes('--backfill') ? '?backfill=1' : ''
const url = 'https://' + ref + '.supabase.co/functions/v1/drive-replays' + suffix
const query = `
do $$
declare existing uuid;
begin
  select id into existing from vault.secrets where name='replay_worker_url';
  if existing is null then
    perform vault.create_secret('${url}','replay_worker_url');
  else
    perform vault.update_secret(existing,'${url}');
  end if;
end $$;
`
execFileSync('node_modules/.bin/supabase', ['db', 'query', '--remote', '--yes', query], {
  stdio: 'inherit',
})
