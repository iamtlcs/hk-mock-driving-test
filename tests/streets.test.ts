import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaults, insideBox, lane, move, previewEye, routes } from '../src/world'
import { actor } from '../src/sim'
import { Session } from './referencePhysics'
import { streetView } from '../src/streetView'

test('Street View follows the selected road position and bearing, without sending a key to Maps URLs', () => {
  // Reference points transformed from EPSG:2326 with pyproj.
  for (const [x, z, lat, lon] of [
    [334.68, 1003.85, 22.2738840869, 114.1872241557],
    [343.23, 43.59, 22.26521231, 114.18730647],
    [-128.72, 1376.11, 22.27724606, 114.18272801],
  ]) {
    const p = { x, z, a: -Math.PI / 2 }
    const link = streetView(p)
    assert.equal(link.embed, undefined)
    const query = new URL(link.external).searchParams
    assert.equal(query.get('map_action'), 'pano')
    assert.equal(query.get('heading'), '270')
    const [latitude, longitude] = query.get('viewpoint')!.split(',').map(Number)
    assert.ok(Math.abs(latitude - lat) < 0.000002 && Math.abs(longitude - lon) < 0.000002)
    const keyed = streetView(p, 'browser-key')
    assert.equal(keyed.external, link.external)
    const embed = new URL(keyed.embed!).searchParams
    assert.equal(embed.get('location'), query.get('viewpoint'))
    assert.equal(embed.get('heading'), query.get('heading'))
    assert.equal(embed.get('source'), 'outdoor')
    assert.equal(embed.get('radius'), '20')
  }
})

test('Street View matches the raised Lee Gardens and Moulin Court preview angles on their own routes', () => {
  for (const [van, pin, heading, pitch] of [
    [true, 512, '16', '12'],
    [false, 298, '48', '9'],
  ] as const) {
    assert.equal(previewEye(!van, pin), undefined)
    const eye = previewEye(van, pin)
    assert.ok(eye)
    const link = streetView(eye, 'browser-key')
    for (const url of [link.external, link.embed!]) {
      const query = new URL(url).searchParams
      assert.equal(query.get('heading'), heading)
      assert.equal(query.get('pitch'), pitch)
    }
  }
})

for (const path of routes) {
  const config = { ...defaults, van: path.van }
  const road = path.van ? 'Leighton Road' : 'Sing Woo Road'
  test('Oncoming 8X follows ' + road + ' then takes its mapped exit across repeated runs', () => {
    const session = new Session(config)
    let count = 0
    for (let tick = 0; tick < 480; tick++) {
      session.time = tick / 2
      session.traffic()
      for (const a of session.actors) {
        if (a.kind !== 'bus' && a.kind !== 'taxi') continue
        const { seg } = path.nearest(a, a.a - Math.PI)
        assert.notEqual(path.name(seg.leg, false), 'Stadium Path')
        if (a.kind !== 'bus') continue
        count++
        // The eastbound 8X continues beyond the slip. In Happy Valley
        // the westbound service leaves Sing Woo via King Kwong Street.
        if (path.van && a.x > 101) {
          assert.ok(path.onRoad(a))
          assert.ok(a.x > 170 || (a.z > 1357 && a.z < 1394))
          continue
        }
        if (!path.van && a.x < 177) {
          assert.ok(a.z < 492)
          assert.ok(
            a.x > 169 ? path.onRoad(a) : a.x < 25 || Math.abs(a.z - (480.8 + 0.384 * (a.x - 150))) < 5,
          )
          continue
        }
        assert.equal(path.name(seg.leg, false), road)
        assert.ok(Math.cos(a.a - seg.a) < -0.8)
        assert.equal(seg.oneWay, false)
      }
    }
    assert.ok(count > 50)
  })
  test('Mapped paint and exit assessment agree on ' + path.legs[0].name + ' loop', () => {
    assert.equal(path.boxes.length, 3)
    const controls = path.controls.filter((c) => c.box)
    assert.equal(controls.length, path.van ? 5 : 3)
    for (const c of controls) {
      const { outline, exit, id } = c.box!
      const painted = (s: number) => insideBox(path.at(s, lane), outline)
      assert.equal(painted(c.s - 0.05), false)
      assert.equal(painted(c.s + 0.05), true)
      assert.equal(painted(exit - 0.05), true)
      assert.equal(painted(exit + 0.05), false)
      for (const blocked of [true, false]) {
        const session = new Session(config)
        session.progress = c.s - 3
        session.departure = true
        // On Sing Woo the painted edge falls between two offset segments of a bend.
        const before = path.at(c.s - 0.05, lane),
          after = path.at(c.s + 0.05, lane)
        const pose = { ...before, a: Math.atan2(after.x - before.x, after.z - before.z) }
        let distance = 0
        while (distance < 1 && !insideBox(move(pose, distance), outline)) distance += 0.01
        assert.ok(distance < 1)
        session.pose = move(pose, distance - session.drive.v.length / 2)
        session.drive.speed = 3
        session.actors = [actor('taxi', path.at(exit + (blocked ? 3.5 : 10), lane))]
        session.assessMotion(session.progress, move(session.pose, -3 / 120))
        assert.equal(
          session.events.some((e) => e.item === 'box'),
          blocked,
          'Box ' + id + ' at ' + c.s,
        )
      }
    }
  })
}
