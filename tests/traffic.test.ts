import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, dist, forward, lateral, routes } from '../src/world'
import { Session, type Actor } from '../src/sim'
import geometry from '../src/streetMeshes.json'

const vehicles = (list: Actor[]) =>
  new Map(list.filter((a) => a.id !== undefined).map((a) => [a.id!, a]))

for (const path of routes) {
  const name = path.van ? 'So Kon Po' : 'Happy Valley'
  test(name + ' retains visible traffic through stops, conflicts and route boundaries', () => {
    const s = new Session({ ...defaults, van: path.van })
    // Stress the worst case. All views together keep every body in sight
    // throughout the box taxi exercise and more than one bus service.
    s.inView = () => true
    s.progress = 500
    let last = vehicles(s.actors)
    assert.ok(last.size > 7)
    const start = last.get(-1)!
    for (let i = 1; i <= 2800; i++) {
      s.time = i * 0.05
      s.traffic()
      const next = vehicles(s.actors)
      assert.equal(next.size, last.size)
      for (const [id, a] of last) {
        const b = next.get(id)
        assert.ok(b)
        assert.equal(a.kind, b.kind)
        assert.ok(dist(a, b) < 0.75, a.kind + ' jumped at ' + s.time)
      }
      if (i === 1200) assert.ok(dist(start, next.get(-1)!) > 100, 'taxi stuck behind an obstacle')
      last = next
    }
  })
  test(name + ' retires and admits vehicles only clear of all camera views', () => {
    const s = new Session({ ...defaults, van: path.van })
    // Alternate an unobstructed front view with a rear-only view. Keep
    // both wing mirrors active and turn the front camera to check a side.
    let last = vehicles(s.actors),
      entered = 0,
      retired = 0
    for (let i = 1; i <= 2400; i++) {
      s.time = i / 10
      s.progress = 6 + ((path.length - 12) * i) / 2400
      s.pose = path.laneAt(s.progress)
      const view = { ...s.pose, a: s.pose.a + (i % 200 < 50 ? 1.94 : 0) }
      const inView = (a: Actor) => {
        const d = dist(a, s.pose)
        return (
          (d < 495 && forward(view, a) > d * 0.68) ||
          (d < 195 &&
            [0, 0.18, -0.18].some((delta) => forward({ ...s.pose, a: s.pose.a + delta }, a) < -d * 0.76))
        )
      }
      s.inView = inView
      s.traffic()
      const next = vehicles(s.actors)
      for (const [id, a] of last)
        if (!next.has(id)) {
          assert.ok(!inView(a) && dist(s.pose, a) >= 35)
          retired++
        }
      for (const [id, a] of next)
        if (!last.has(id)) {
          assert.ok(!inView(a) && dist(s.pose, a) >= 35)
          entered++
        }
      last = next
    }
    assert.ok(entered > 0 && retired > 0)
  })
  test(name + ' survey furniture keeps roads and the rear approach clear', () => {
    const mesh = geometry[path.van ? 'van' : 'car']
    const start = path.at(0)
    assert.ok(
      mesh.hydrants.length >= 10 &&
        mesh.walls.length > 10 &&
        mesh.fences.length > 10 &&
        mesh.gates.length > 10,
    )
    const check = ([x, z]: number[]) => {
      const p = { x, z }
      assert.ok(!path.onRoad(p), 'object on road at ' + x + ',' + z)
      if (path.van)
        assert.ok(forward(start, p) < -26 || forward(start, p) > 0 || Math.abs(lateral(start, p)) > 4.45)
      else if (dist(start, p) < 28) {
        // The Hawthorn approach now bends around a surveyed divider.
        for (const dx of [-0.25, 0.25])
          for (const dz of [-0.25, 0.25])
            assert.ok(!path.onRoad({ x: x + dx, z: z + dz }), 'object overhangs the bend')
      }
    }
    for (const p of [...mesh.trees, ...mesh.hydrants, ...mesh.lamps]) check(p)
    for (const line of [...mesh.walls, ...mesh.fences, ...mesh.gates]) {
      line.forEach(check)
      for (let i = 1; i < line.length; i++) check(line[i].map((n, k) => (n + line[i - 1][k]) / 2))
    }
  })
}
