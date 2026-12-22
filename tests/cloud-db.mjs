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
await db.exec(`reset role;delete from auth.users where id='${a}'`)
assert.deepEqual(await rows(), [1])
console.log('Postgres retention, idempotency, isolation, grants and deletion passed')
await db.close()
