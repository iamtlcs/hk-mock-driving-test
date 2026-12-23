import { createClient } from '@supabase/supabase-js'
import { historyLimit, packFrames, unpackFrames } from './replayCodec'
import type { Report } from './sim'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const cloud = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

export type HistoryEntry = Report & { replayUntil?: string | null; reportUntil?: string }

export async function listDrives(owner: string) {
  const { data, error } = await cloud!
    .from('drive_sessions')
    .select('report,replay_expires_at,report_expires_at')
    .eq('owner_id', owner)
    .order('saved_at', { ascending: false })
    .order('started_ms', { ascending: false })
    .limit(historyLimit)
  if (error) throw error
  return data.map((row): HistoryEntry => ({
    ...row.report,
    frames: [],
    replayUntil: row.replay_expires_at,
    reportUntil: row.report_expires_at,
  }))
}

export async function saveDrive(owner: string, report: Report) {
  const { frames, ...summary } = report
  const body = new FormData()
  body.set('owner', owner)
  body.set('summary', JSON.stringify(summary))
  body.set('recording', await packFrames(frames), 'replay.json.gz')
  const { error } = await cloud!.functions.invoke('drive-replays', { body })
  if (error) throw error
}

export async function loadFrames(owner: string, when: number) {
  const { data, error } = await cloud!
    .from('drive_sessions')
    .select('replay_path,replay')
    .eq('owner_id', owner)
    .eq('started_ms', when)
    .single()
  if (error) throw error
  if (!data.replay_path) return data.replay ? unpackFrames(data.replay) : []
  const file = await cloud!.storage.from('replays').download(data.replay_path)
  if (file.error) throw file.error
  return unpackFrames(file.data)
}
