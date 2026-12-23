import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const a = '00000000-0000-4000-8000-000000000001',
  b = '00000000-0000-4000-8000-000000000002'
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'), ('${b}');
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;`)
await db.exec(readFileSync('supabase/migrations/202612220001_drive_sessions.sql', 'utf8'))
const save = (id, n) =>
  db.query("select public.save_drive($1,$2,'abc')", [id, JSON.stringify({ when: n })])
const rows = async () =>
  (
    await db.query('select started_ms::int as t from public.drive_sessions order by started_ms')
  ).rows.map((x) => x.t)
await db.exec('set role anon')
await assert.rejects(rows)
await assert.rejects(save(a, 1))
await db.exec(`set role authenticated;set test.uid='${a}'`)
for (let i = 1; i <= 21; i++) await save(a, i)
await save(a, 21)
assert.deepEqual(
  await rows(),
  Array.from({ length: 20 }, (_, i) => i + 2),
)
await assert.rejects(save(b, 22))
await assert.rejects(db.exec('delete from public.drive_sessions'))
await db.exec(`set test.uid='${b}'`)
assert.deepEqual(await rows(), [])
await save(b, 1)
assert.deepEqual(await rows(), [1])
await db.exec(`reset role;
create role service_role;
create schema storage;
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;`)
await db.exec(readFileSync('supabase/migrations/202612230001_replay_storage.sql', 'utf8'))
const path = a + '/test.json.gz'
await db.exec(`insert into storage.objects(bucket_id,name) values ('replays','${path}');
set role authenticated;set test.uid='${a}'`)
assert.deepEqual(
  await rows(),
  Array.from({ length: 10 }, (_, i) => i + 12),
)
const attach = (owner, n, file) =>
  db.query('select public.save_drive($1,$2,$3)', [owner, JSON.stringify({ when: n }), file])
const files = async () => (await db.query('select name from storage.objects')).rows
assert.deepEqual(await files(), [])
await assert.rejects(attach(a, 22, a + '/missing.json.gz'))
await attach(a, 22, path)
await attach(a, 22, path)
assert.equal((await rows()).length, 10)
assert.deepEqual(await files(), [{ name: path }])
await assert.rejects(db.query('select public.stale_replays()'))
await db.exec(`set test.uid='${b}'`)
await assert.rejects(attach(b, 22, path))
assert.deepEqual(await files(), [])
await db.exec(`reset role;update storage.objects set created_at=now()-interval '2 hours'`)
assert.deepEqual((await db.query('select public.stale_replays()')).rows, [])
await db.exec(`delete from auth.users where id='${a}'`)
assert.deepEqual((await db.query('select public.stale_replays()')).rows, [{ stale_replays: path }])
assert.deepEqual(await rows(), [1])
console.log('Postgres retention, idempotency, isolation, grants and deletion passed')
await db.close()
