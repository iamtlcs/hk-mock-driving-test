export const levels = [
  { radius: 200, width: 900 },
  { radius: 270, width: 1170 },
  { radius: 360, width: 1440 },
  { radius: 420, width: 1440 },
]
export type DetailBudget = (typeof levels)[number]

export const caps = [...new Set(levels.map((level) => level.width))]

export function distanceBudget(distance: number | undefined, automatic: DetailBudget) {
  return levels.find((level) => level.radius === distance) ?? automatic
}
