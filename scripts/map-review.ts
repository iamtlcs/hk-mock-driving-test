// Run from the repo root with npx tsx scripts/map-review.ts van 811
import { routes } from '../src/world'
import { streetView } from '../src/streetView'

const [, , vehicle, metres] = process.argv
const path = routes[vehicle === 'van' ? 1 : 0]
const s = Number(metres)
if (!['van', 'car'].includes(vehicle) || !Number.isFinite(s) || s < 0 || s > path.length)
  throw new Error('Choose car or van and a distance in metres within the route.')
const p = path.at(s)
console.log(vehicle, s, 'm', path.name(path.nearest(p, p.a, s).seg.leg, false))
for (const [i, label] of ['Ahead', 'Right', 'Behind', 'Left'].entries()) {
  console.log(label, streetView({ ...p, a: p.a + (i * Math.PI) / 2 }).external)
}
