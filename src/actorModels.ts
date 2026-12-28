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
}
export function nativeActor(a: Actor) {
  const model =
    a.kind === 'walker'
      ? 100 + ((a.style ?? 0) % walkerStyles)
      : actorModels[a.kind] + ((a.kind === 'car' || a.kind === 'van') && a.style === 1 ? 1 : 0)
  const dimensions = Math.round(a.w * 100) * 10000 + Math.round(a.l * 100)
  return { model, dimensions }
}
