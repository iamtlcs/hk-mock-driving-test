import type { Frame } from './sim'

export const historyLimit = 10

export async function packFrames(frames: Frame[]) {
  const stream = new Blob([JSON.stringify(frames)]).stream().pipeThrough(new CompressionStream('gzip'))
  const blob = await new Response(stream).blob()
  if (blob.size > 12 * 1024 * 1024) throw new Error('Replay too large')
  return blob.slice(0, blob.size, 'application/gzip')
}

// Inline Base64 recordings remain readable during the Storage rollout.
export async function unpackFrames(recording: Blob | string): Promise<Frame[]> {
  const blob =
    typeof recording === 'string'
      ? new Blob([Uint8Array.from(atob(recording), (c) => c.charCodeAt(0))])
      : recording
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
