import { createClient } from '@supabase/supabase-js'
import { packFrames, unpackFrames } from './replayCodec'
import type { Report } from './sim'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const cloud = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

export async function listDrives(owner: string) {
  const { data, error } = await cloud!
    .from('drive_sessions')
    .select('report')
    .eq('owner_id', owner)
    .order('saved_at', { ascending: false })
    .order('started_ms', { ascending: false })
    .limit(20)
  if (error) throw error
  return data.map((row) => ({ ...row.report, frames: [] }) as Report)
}

export async function saveDrive(owner: string, report: Report) {
  const { frames, ...summary } = report
  const { error } = await cloud!.rpc('save_drive', {
    expected_owner: owner,
    summary,
    recording: await packFrames(frames),
  })
  if (error) throw error
}

export async function loadFrames(owner: string, when: number) {
  const { data, error } = await cloud!
    .from('drive_sessions')
    .select('replay')
    .eq('owner_id', owner)
    .eq('started_ms', when)
    .single()
  if (error) throw error
  return unpackFrames(data.replay)
}
