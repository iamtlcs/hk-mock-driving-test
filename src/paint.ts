// Dimensions in metres from Transport Department TPDM Vol. 3, ch. 5.
// Offsets are relative to the direction of the drawing's polyline.
export function lineStrokes(code: number) {
  const stroke = (on = Infinity, gap = 0, width = 0.1, offset = 0) => ({
    on,
    period: on + gap,
    width,
    offset,
  })
  switch (code) {
    case 1001:
      return [-0.15, 0.15].map((x) => stroke(Infinity, 0, 0.15, x))
    case 1002:
    case 1003: {
      const sign = code === 1002 ? 1 : -1
      return [stroke(Infinity, 0, 0.15, -0.15 * sign), stroke(1, 5, 0.1, 0.125 * sign)]
    }
    case 1007:
      return [stroke(1, 1, 0.2)]
    case 1040:
      return [-0.115, 0.115].map((x) => stroke(Infinity, 0, 0.105, x))
    case 1101:
      return [stroke(1, 5)]
    case 1102:
      return [stroke(2, 7)]
    case 1103:
      return [stroke(3, 5)]
    case 1104:
      return [stroke(4, 2)]
    case 1105:
      return [stroke(6, 3)]
    case 1106:
      return [stroke(0.6, 0.3)]
    case 1107:
      return [stroke(1, 1)]
    default:
      return [stroke()]
  }
}

// Horizontal slots in the existing road-text mask (atlas cell 29).
export const stencils = {
  stop: ['STOP', '停'],
  bus: ['BUS', 'STOP', '巴士站'],
  driveway: ['KEEP', 'CLEAR', '請 勿', '停 車'],
}

export function stencilRange(name: keyof typeof stencils) {
  const keys = Object.keys(stencils)
  return { start: keys.indexOf(name) / keys.length, width: 1 / keys.length }
}
