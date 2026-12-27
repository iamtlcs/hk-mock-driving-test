export type TouchAxis = 'steer' | 'brake' | 'throttle'
type Contact = {
  id: number
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
  value: number
}

const unit = (n: number) => Math.max(0, Math.min(1, n))

// Each axis owns one finger independently. Capturing the starting rectangle keeps
// a held input stable even as the mobile browser hides its address bar.
export class TouchInput {
  private contacts: Partial<Record<TouchAxis, Contact>> = {}

  value(axis: TouchAxis) {
    return this.contacts[axis]?.value
  }

  start(axis: TouchAxis, id: number, rect: Contact['rect'], x: number, y: number) {
    if (this.contacts[axis]) return false
    this.contacts[axis] = { id, rect, value: 0 }
    this.move(axis, id, x, y)
    return true
  }

  move(axis: TouchAxis, id: number, x: number, y: number) {
    const contact = this.contacts[axis]
    if (contact?.id !== id) return
    const { left, top, width, height } = contact.rect
    if (axis === 'steer') {
      // A quiet centre for straight roads, with full lock just inside either edge.
      const offset = 2 * ((x - left) / width) - 1
      const travel = unit((Math.abs(offset) - 0.07) / 0.81)
      contact.value = travel === 0 ? 0 : Math.sign(offset) * travel * (0.35 + 0.65 * travel)
    } else {
      // Press near the base for a gentle start. The top fifth gives full braking.
      const travel = unit((1 - (y - top) / height) / 0.8)
      contact.value = axis === 'brake' ? travel : travel * travel
    }
  }

  end(axis: TouchAxis, id: number) {
    if (this.contacts[axis]?.id === id) delete this.contacts[axis]
  }

  clear() {
    this.contacts = {}
  }
}
