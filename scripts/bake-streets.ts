import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { kinds } from '../src/geometry'
import { bake } from '../src/surveyBake'

// The web host reads the bilingual sign list. Unity reads the remaining
// bytes directly (RouteSurvey.cs). All cells are independent gzip streams.
await mkdir('src/generated', { recursive: true })
for (const van of [false, true]) {
  const { cells, labels } = bake({ van })
  const names = Buffer.from(JSON.stringify(labels))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(names.length)
  const header = Buffer.alloc(8)
  header.writeUInt32LE(1)
  header.writeUInt32LE(cells.length, 4)
  const chunks = [prefix, names, header]
  for (const cell of cells) {
    const { position, uv, color } = cell.buffers
    const n = position.length / 3
    if (
      n % 4 ||
      n * 2 !== uv.length ||
      n * 4 !== color.length ||
      ![position, uv, color].every((a) => a.every(Number.isFinite))
    )
      throw Error('Invalid survey quad')
    const compressed = gzipSync(Buffer.concat([position, uv, color].map((a) => Buffer.from(a.buffer))))
    const info = Buffer.alloc(32)
    info.writeUInt32LE(kinds.indexOf(cell.kind))
    info.writeFloatLE(cell.signal, 4)
    cell.bounds.forEach((x, i) => info.writeFloatLE(x, 8 + i * 4))
    info.writeUInt32LE(n, 24)
    info.writeUInt32LE(compressed.length, 28)
    chunks.push(info, compressed)
  }
  const file = 'src/generated/' + (van ? 'van' : 'car') + '.bytes'
  const bytes = Buffer.concat(chunks)
  await writeFile(file, bytes)
  console.log(file, cells.length, 'cells', bytes.length, 'bytes')
}
