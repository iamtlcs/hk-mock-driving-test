import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const url = Deno.env.get('SUPABASE_URL')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const bucket = admin.storage.from('replays')
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function reply(status: number) {
  return Response.json({ ok: status === 200 }, { status, headers })
}

// Only the scheduled worker can backfill legacy recordings. Verify the bytes
// before swapping the pointer. A failed or racing update leaves an orphan.
async function migrateOne() {
  const { data, error } = await admin
    .from('drive_sessions')
    .select('owner_id,started_ms,replay')
    .not('replay', 'is', null)
    .order('saved_at')
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data) return
  const bytes = Uint8Array.from(atob(data.replay), (c) => c.charCodeAt(0))
  const path = data.owner_id + '/' + crypto.randomUUID() + '.json.gz'
  const upload = await bucket.upload(path, bytes, { contentType: 'application/gzip' })
  if (upload.error) throw upload.error
  const read = await bucket.download(path)
  if (read.error) throw read.error
  const check = new Uint8Array(await read.data.arrayBuffer())
  if (check.length !== bytes.length || check.some((v, i) => v !== bytes[i]))
    throw Error('Verification failed')
  const update = await admin
    .from('drive_sessions')
    .update({ replay_path: path, replay: null })
    .eq('owner_id', data.owner_id)
    .eq('started_ms', data.started_ms)
    .not('replay', 'is', null)
  if (update.error) throw update.error
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply(405)
  try {
    const token = req.headers.get('X-Replay-Worker')
    if (token) {
      const auth = await admin.rpc('replay_worker_authorized', { token })
      if (auth.error || !auth.data) return reply(403)
      const stale = await admin.rpc('stale_replays')
      if (stale.error) throw stale.error
      if (stale.data.length) {
        const removed = await bucket.remove(stale.data)
        if (removed.error) throw removed.error
      }
      if (new URL(req.url).searchParams.get('backfill') === '1') await migrateOne()
      return reply(200)
    }
    const authorization = req.headers.get('Authorization') ?? ''
    if (!authorization.startsWith('Bearer ')) return reply(401)
    const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
    })
    const { data, error } = await user.auth.getUser(authorization.slice(7))
    if (error || !data.user) return reply(401)
    const owner = data.user.id
    const form = await req.formData()
    if (owner !== form.get('owner')) return reply(403)
    const file = form.get('recording'),
      text = form.get('summary')
    if (
      !(file instanceof File) ||
      file.size > 12582912 ||
      typeof text !== 'string' ||
      new Blob([text]).size > 1048576
    )
      return reply(400)
    const magic = new Uint8Array(await file.slice(0, 3).arrayBuffer())
    if (magic[0] !== 31 || magic[1] !== 139 || magic[2] !== 8) return reply(400)
    const summary = JSON.parse(text)
    if (!Number.isSafeInteger(summary?.when)) return reply(400)
    const path = owner + '/' + crypto.randomUUID() + '.json.gz'
    const upload = await bucket.upload(path, await file.arrayBuffer(), {
      contentType: 'application/gzip',
    })
    if (upload.error) throw upload.error
    // Never remove on ambiguous RPC failure: the transaction may have committed.
    const save = await user.rpc('save_drive', { expected_owner: owner, summary, recording: path })
    if (save.error) throw save.error
    return reply(200)
  } catch (error) {
    console.error('Replay operation failed', error instanceof Error ? error.name : 'API error')
    return reply(500)
  }
})
