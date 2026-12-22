export const levels = [
  { groups: 10, sharp: 3, radius: 200, width: 900 },
  { groups: 16, sharp: 4, radius: 270, width: 1170 },
  { groups: 28, sharp: 7, radius: 360, width: 1440 },
  { groups: 36, sharp: 8, radius: 420, width: 1440 },
]
export type DetailBudget = (typeof levels)[number]

export const caps = [...new Set(levels.map((level) => level.width))]

export function distanceBudget(distance: number | undefined, automatic: DetailBudget) {
  return levels.find((level) => level.radius === distance) ?? automatic
}
