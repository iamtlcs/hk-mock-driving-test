import type { Actor } from './traffic'

// IDs match StreetActors.cs. The native player advances a pedestrian's
// gait from the clock and speed, including on replays.
export const walkerStyles = 24

const actorModels = {
  car: 1,
  taxi: 3,
  van: 4,
  bus: 6,
  school: 7,
  green: 8,
  coach: 9,
  tram: 10,
  cone: 11,
  cart: 12,
  scooter: 13,
}
export function nativeActor(a: Actor) {
  let model: number
  if (a.kind === 'walker') model = 100 + ((a.style ?? 0) % walkerStyles)
  else {
    // Meter bays use a narrower body and a separate Unity mesh cache key.
    model = a.kind === 'car' && a.bay ? 15 : actorModels[a.kind]
    if (a.style === 1 && (a.kind === 'car' || a.kind === 'van' || a.kind === 'scooter')) model++
  }
  // Bits 5 and 6 request the left/right lamp variant in StreetActors.
  // Keep the nine-float packet and legacy recordings compatible.
  if (model <= actorModels.taxi && a.indicator) model += a.indicator < 0 ? 32 : 64
  const dimensions = Math.round(a.w * 100) * 10000 + Math.round(a.l * 100)
  return { model, dimensions }
}
