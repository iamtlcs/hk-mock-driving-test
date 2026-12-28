import { angle, bayTest, vehicle, yardLayout, type Config, type Path, type Pose } from './world'

// A road-name boundary can be in the middle of a turn, or well after
// the fork. Keep the instruction visible through the actual manoeuvre.
export function roadCue(path: Path, progress: number, zh: boolean) {
  const T = (en: string, cn: string) => (zh ? cn : en)
  const cue = (s: number, dir: number, label: string, detail = '') => ({
    s,
    dir,
    label,
    detail,
    distance: Math.max(0, Math.ceil(s - progress)),
  })
  if (path.van && progress > path.legs[1].s + 7 && progress < 423)
    return cue(
      404,
      -1,
      T('Keep left at the split', '分岔口靠左'),
      T('Follow the slip lane towards Leighton Road', '沿左邊支路往禮頓道'),
    )
  for (const [index, leg] of path.legs.entries()) {
    if (!index || leg.name === 'Wong Nai Chung junction') continue
    const returning = leg.s === path.linkReturn
    const distance = progress - leg.s
    if (distance >= (returning ? 22 : leg.dir ? 7 : 3)) continue
    if (returning)
      return cue(
        leg.s,
        1,
        T('Turn right onto Caroline Hill Road', '右轉入加路連山道'),
        distance < -12
          ? T('Use the right lane towards the stadium', '靠右線往大球場')
          : distance < 5
            ? T('Turn before the island', '在安全島前右轉')
            : T('Follow the bend towards the stadium', '沿彎位往大球場'),
      )
    if (leg.name === 'Holly Road')
      return cue(
        leg.s,
        1,
        T('Turn right onto Holly Road', '右轉入冬青道'),
        T('Return to the test centre via Hawthorn Road', '經荷塘道返回考試中心'),
      )
    if (leg.name === 'Link Road')
      return cue(
        leg.s,
        0,
        T('Straight on to Link Road', '直駛入連道'),
        T('Through the box, then downhill', '過黃格後落斜'),
      )
    if (leg.name === 'Leighton Road')
      return cue(488, -1, T('Take the left slip to Leighton Road', '沿左邊支路往禮頓道'))
    if (leg.name === 'Blue Pool Road')
      return cue(leg.s, -1, T('Sharp left onto Blue Pool Road', '急左轉入藍塘道'))
    const direction = leg.dir === 1 ? T('Turn right onto ', '右轉入') : T('Turn left onto ', '左轉入')
    return cue(leg.s, leg.dir, direction + (zh ? leg.zh : leg.name))
  }
  return cue(path.length - 10, 0, T('Stop at the finish marker', '駛至終點標記停車'))
}

// Nominal low-speed practice arcs. These are teaching targets for the two
// simulated yards. Scoring still checks the vehicle footprint and gear changes.
export function yardPlan(c: Config) {
  const y = yardLayout(c.van)
  const axle = vehicle(c).wheelbase / 2
  const radius = c.van ? 4.7 : 3.7
  const turn = Math.acos((1 - (y.parkingStart.x - y.start.x) / (2 * radius)) / 2)
  const park = c.van ? Math.PI / 2 : Math.acos(1 - (y.bay.x - y.parkingStart.x) / (2 * radius))
  const pullUp = c.van ? y.z - radius - axle : y.z + 0.95 - 2 * radius * Math.sin(park)
  const start = 6
  // Draw the vehicle centre along each circular rear-axle arc.
  let pose: Pose = { ...y.start, z: start }
  function arc(r: number, yaw: number) {
    const points = Array.from({ length: 17 }, (_, i) => {
      const a = pose.a + (yaw * i) / 16
      return {
        x: pose.x + r * (Math.cos(pose.a) - Math.cos(a)) + axle * (Math.sin(a) - Math.sin(pose.a)),
        z: pose.z + r * (Math.sin(a) - Math.sin(pose.a)) + axle * (Math.cos(a) - Math.cos(pose.a)),
        a,
      }
    })
    pose = points[points.length - 1]
    return points
  }
  const enter = [y.start, pose]
  const first = arc(radius, turn)
  const back = arc(-radius, Math.PI - 2 * turn)
  const exit = arc(radius, turn)
  const approach = [pose, { ...pose, z: pullUp }]
  pose = approach[1]
  const reverse = arc(-radius, park)
  const align = c.van ? [pose, y.bay] : arc(radius, -park)
  return { start, turn, park, pullUp, paths: [enter, first, back, exit, approach, reverse, align] }
}

export function yardCue(
  c: Config,
  plan: ReturnType<typeof yardPlan>,
  pose: Pose,
  step: number,
  readyToPark: boolean,
  shifts: number[],
  gear: number,
  speed: number,
) {
  const T = (en: string, zh: string) => (c.zh ? zh : en)
  const go = c.manual ? T('1st gear', '一波') : T('D', 'D 波')
  const cue = (stage: number, dir: number, label: string, detail: string, stop = false) => ({
    stage,
    dir,
    label,
    detail,
    stop,
  })
  const returning = Math.PI / 2 + angle(pose.a - Math.PI / 2)
  const stopped = Math.abs(speed) < 0.05
  if (step === 0) {
    const forwardAgain =
      shifts.length >= 3 || (shifts.length === 2 && returning >= Math.PI - plan.turn - 0.07)
    if (forwardAgain) {
      if (gear <= 0 && shifts.length < 3)
        return cue(
          3,
          1,
          stopped ? T('Select ', '轉入') + go : T('Stop before driving forward', '先停車再向前駛'),
          T('Look around, then steer right', '環顧四周，再扭右軚'),
          true,
        )
      return cue(
        3,
        1,
        T('Drive forward and turn right', '向前駛，扭右軚'),
        T('Straighten in the return lane', '駛入回程車道，回正軚盤'),
      )
    }
    if (shifts.length === 2 || returning >= plan.turn - 0.07) {
      if (gear !== -1 && shifts.length < 2)
        return cue(
          2,
          -1,
          stopped
            ? T('Select R and check behind', '轉入 R 波，望清車後')
            : T('Stop before reversing', '停車準備倒後'),
          T('Check both blind spots', '望清左右盲點'),
          true,
        )
      return cue(
        2,
        -1,
        T('Reverse with left steering', '左軚慢慢倒後'),
        T('Watch the cones behind you', '留意車後雪糕筒'),
      )
    }
    if (pose.z < plan.start - 0.4 && returning < 0.25)
      return cue(
        0,
        0,
        T('Drive straight past the dashed line', '直駛越過虛線'),
        T('Turn right at the gold dot', '到金色圓點開始扭右軚'),
      )
    return cue(
      1,
      1,
      T('Turn right across the lane', '扭右軚橫過車道'),
      T('Slow down before the cones', '到雪糕筒前減速'),
    )
  }
  if (step === 2) return cue(6, 0, T('Parking complete', '泊車完成'), '', true)
  if (bayTest(pose, c))
    return cue(6, 0, T('Stop now', '現在停車'), T('Inside the target', '已進入目標範圍'), true)
  if (shifts.at(-1) !== -1) {
    if (!readyToPark && gear <= 0)
      return cue(
        4,
        0,
        stopped ? T('Select ', '轉入') + go : T('Stop before shifting forward', '停車後再轉前進波'),
        T('Drive forward to the gold dot first', '先向前駛至金色圓點'),
        true,
      )
    if (!readyToPark)
      return cue(
        4,
        0,
        T('Drive past the bay on your left', '直駛越過左邊車位'),
        T('Stop at the gold dot', '駛至金色圓點停車'),
      )
    if (gear !== -1)
      return cue(
        5,
        -1,
        stopped
          ? T('Check behind and select R', '望清車後，轉入 R 波')
          : T('Stop before reversing', '停車準備倒後'),
        T('Check both mirrors and blind spots', '望清兩邊車鏡及盲點'),
        true,
      )
  }
  const rotated = angle(pose.a - Math.PI)
  // After the change of lock in S-parking, the heading decreases again.
  // Compare the rear axle with the changeover point to keep the second
  // instruction active while the front swings into the bay.
  const pivot = plan.paths[5].at(-1)!
  const axle = vehicle(c).wheelbase / 2
  const rear = pose.x - axle * Math.sin(pose.a)
  const changeover = pivot.x - axle * Math.sin(pivot.a)
  if (rotated < plan.park - 0.07 && rear < changeover - 0.2)
    return cue(
      5,
      -1,
      T('Reverse left into the bay', '扭左軚倒入車位'),
      T('Watch the rear corner in the left mirror', '望左鏡留意車尾角'),
    )
  if (!c.van && rotated > 0.1)
    return cue(
      6,
      1,
      T('Reverse with right steering', '繼續倒後，扭右軚'),
      T('Bring the front into the bay', '將車頭收入車位'),
    )
  return cue(
    6,
    0,
    T('Straighten and reverse slowly', '回正軚盤慢慢倒後'),
    c.van
      ? T('Stop with the rear in the yellow strip', '車尾全入黃格便停車')
      : T('Stop inside the white lines', '全車入白線便停車'),
  )
}
