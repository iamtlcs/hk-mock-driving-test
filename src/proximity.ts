import Havok, { type HP_ShapeId, type Quaternion } from '@babylonjs/havok'
import wasm from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'
import type { Pose } from './world'
import { clearance, type Actor } from './sim'

const physics = Havok({ locateFile: () => wasm })
const rot = (a: number): Quaternion => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
// All training roads are at grade. Use planar, upright volumes even on slopes.
export async function proximity() {
  const h = await physics
  const world = h.HP_World_Create()[1],
    coll = h.HP_QueryCollector_Create(1)[1]
  const target = h.HP_Body_Create()[1]
  const shapes = new Map<string, HP_ShapeId>()
  function shape(w: number, l: number) {
    const key = w + 'x' + l
    if (!shapes.has(key)) shapes.set(key, h.HP_Shape_CreateBox([0, 0, 0], [0, 0, 0, 1], [w, 2, l])[1])
    return shapes.get(key)!
  }
  return {
    distance(p: Pose, w: number, l: number, b: Actor) {
      const gap = clearance(p, w, l, b)
      if (gap > 2) return gap
      h.HP_Body_SetShape(target, shape(b.w, b.l))
      h.HP_Body_SetQTransform(target, [[b.x - p.x, 0, b.z - p.z], rot(b.a)])
      h.HP_World_AddBody(world, target, false)
      h.HP_World_ShapeProximityWithCollector(world, coll, [
        shape(w, l),
        [0, 0, 0],
        rot(p.a),
        3,
        false,
        [BigInt(0)],
      ])
      const actual = h.HP_QueryCollector_GetNumHits(coll)[1]
        ? h.HP_QueryCollector_GetShapeProximityResult(coll, 0)[1][0]
        : gap
      h.HP_World_RemoveBody(world, target)
      return gap < 0 ? gap : actual
    },
    dispose() {
      h.HP_Body_Release(target)
      for (const s of shapes.values()) h.HP_Shape_Release(s)
      h.HP_QueryCollector_Release(coll)
      h.HP_World_Release(world)
    },
  }
}
