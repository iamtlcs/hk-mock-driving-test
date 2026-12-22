import type { Frame } from './sim'

// Encode in blocks to avoid exceeding the browser's function argument limit.
export async function packFrames(frames: Frame[]) {
  const stream = new Blob([JSON.stringify(frames)]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  if (bytes.length > 12 * 1024 * 1024) throw new Error('Replay too large')
  const parts = []
  for (let i = 0; i < bytes.length; i += 32768)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)))
  return btoa(parts.join(''))
}

export async function unpackFrames(encoded: string): Promise<Frame[]> {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}
