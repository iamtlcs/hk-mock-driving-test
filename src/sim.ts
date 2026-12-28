import { roadCue, yardPlan, yardCue } from './navigation'
import type { NativePhysics } from './nativePhysics'
import { Fleet, actor, clearance, hawthornParking, type Actor } from './traffic'
export { actor, clearance, type Actor } from './traffic'
import { meteredParking, streetParking } from './parking'
import { MidblockCrossing, Pedestrians, pedestrianPractice } from './pedestrians'
import { TrafficMotion, physicsInterval, trafficInterval } from './trafficMotion'
import { Drive, idleInput } from './drive'
import {
  stadiumPoint,
  type Config,
  type Pose,
  route,
  dist,
  forward,
  lateral,
  angle,
  move,
  phase,
  stopRequired,
  lane,
  half,
  insideBox,
  bayTest,
  yardLayout,
  insideYard,
} from './world'
export type Grade = 'good' | 'note' | 'minor' | 'serious'
type Finding = {
  time: number
  street: string
  grade: Grade
  item: string
  text: string
  fix: string
}
export type Frame = {
  p: Pose
  s: number
  time: number
  speed: number
  signal: number
  gear: string
  actors: Actor[]
  yard: boolean
  look: number
  zoom?: number
  lookUp?: number // radians, absent in older replays
  rpm: number
  steer: number
}
export type Report = {
  trafficSeed?: number
  c: Config
  when: number
  time: number
  metres: number
  done: boolean
  failed: boolean
  assisted: boolean
  events: Finding[]
  frames: Frame[]
}
export type View = 'left' | 'right' | 'back' | 'leftBlind' | 'rightBlind' | 'front'
// Practice tolerances in seconds. These are simulator settings, not exam rules.
const standardTiming = { mirror: 5, blind: 4, lead: 0.6, cancel: 0.5 }
function observation(last: number, now: number, windowSeconds: number) {
  return last < 0 ? 'missing' : now - last > windowSeconds ? 'stale' : 'recent'
}
const passingTiming = { mirror: 9, blind: 8, lead: 0, cancel: 2 }
type Evidence = {
  timing: typeof standardTiming
  time: number
  signal: number
  signalAt: number
  signalS: number
  checks: Record<View, number>
}
export const signalIssue = (
  dir: number,
  on: number,
  lead: number,
  misleading: boolean,
  minimumLead = standardTiming.lead,
) => {
  if (dir !== on) return on === 0 ? 'missing' : 'wrong'
  if (lead < minimumLead) return 'late'
  if (misleading) return 'early'
  return 'ok'
}
export function boxBlocked(exitSpace: number, length: number, exception: boolean, rail: boolean) {
  return exitSpace < length + 0.5 && !(exception && !rail)
}
export const ruleGuide =
  'https://www.td.gov.hk/filemanager/en/publication/guide%20to%20private%20car%20and%20light%20goods%20vehicle%20driving%20test_eng_202511.pdf'
export function result(events: Finding[]) {
  const scores = new Map<string, number>()
  for (const e of events) {
    if (e.grade === 'serious') return true
    if (e.grade === 'minor') {
      const n = (scores.get(e.item) ?? 0) + 1
      scores.set(e.item, n)
      if (n >= 3) return true
    }
  }
  return false
}
export class Session {
  native?: Pick<NativePhysics, 'powertrain' | 'advance' | 'traffic' | 'clearance'>
  distance = clearance
  path
  drive
  input = idleInput()
  pose: Pose
  progress = 6
  time = 0
  metres = 0
  side = lane
  events: Finding[] = []
  frames: Frame[] = []
  bounds = false
  assisted = false
  done = false
  yard
  yardStep = 0
  private reachedPullUp = false
  private lastMotion = 0
  roadCheckpoint?: number
  readonly plan
  private detourExit?: number
  shifts: number[] = []
  routeAdvice = ''
  signal = 0
  signalAt = -99
  signalS = 0
  peak = 0
  private centredTime = 0
  moving = false
  flash = false
  view: View = 'front'
  look = 0
  zoom = 1
  lookUp = 0
  checks: Record<View, number> = {
    left: -99,
    right: -99,
    back: -99,
    leftBlind: -99,
    rightBlind: -99,
    front: 0,
  }
  notice = ''
  noticeEnd = 0
  actors: Actor[] = []
  blocked = ''
  wrong = false
  lost = 0
  laneBase = lane
  lastTurn = -1
  lastStop = -1
  nextFrame = 0
  startTime = Date.now()
  cool = new Map<string, number>()
  departure = false
  nextActor = 0
  readonly parked: Actor[]
  readonly metered: Actor[]
  fleet: Fleet
  inView?: (a: Actor) => boolean
  pedestrians = new Pedestrians()
  midblock: MidblockCrossing
  trafficTick = 0
  private motion = new TrafficMotion()
  committed?: Evidence
  pendingTurn?: { heading: number; index: number; evidence: Evidence }
  lastIndication = 0
  lastCancel = -9
  headwayTime = 0
  coasting = 0
  constructor(
    public c: Config,
    public practiceStart?: number,
    readonly trafficSeed = 0,
  ) {
    this.fleet = new Fleet(trafficSeed, c.traffic)
    this.path = route(c)
    this.plan = yardPlan(c)
    this.parked = streetParking(this.path, trafficSeed, c.traffic, practiceStart)
    this.metered = meteredParking(this.path, trafficSeed, c.traffic, practiceStart)
    this.midblock = new MidblockCrossing(
      this.path,
      trafficSeed,
      c.traffic ?? 'medium',
      this.parked,
      practiceStart ?? 6,
    )
    this.drive = new Drive(c)
    this.yard = c.yard
    this.pose = this.yard ? yardLayout(c.van).start : this.path.laneAt(6)
    if (practiceStart !== undefined) this.reset(practiceStart)
    else this.traffic()
  }
  tr(en: string, zh: string) {
    return this.c.zh ? zh : en
  }
  get km() {
    return Math.round(Math.abs(this.drive.speed) * 3.6)
  }
  get leg() {
    return this.path.legs.findLastIndex((l) => l.s <= this.progress)
  }
  get road() {
    return this.yard
      ? this.tr(
          'Practice yard · ' + (this.c.van ? 'So Kon Po' : 'Happy Valley'),
          this.c.van ? '掃桿埔練習場' : '跑馬地練習場',
        )
      : this.path.name(this.leg, this.c.zh)
  }
  get next() {
    return this.path.legs[this.leg + 1]
  }
  get control() {
    return this.path.controls.find((x) => x.s > this.progress - 2)
  }
  get canFinish() {
    return (
      !this.yard &&
      !this.wrong &&
      !this.blocked &&
      this.progress >= this.path.length - 10 &&
      this.metres > (this.path.length - (this.practiceStart ?? 0)) * 0.82
    )
  }
  get hazardPractice() {
    const drill = pedestrianPractice(this.c.van)
    return this.practiceStart === drill.start ? drill : undefined
  }
  get manoeuvre() {
    return roadCue(this.path, this.progress, this.c.zh)
  }
  private get readyToPark() {
    return this.reachedPullUp || this.pose.z <= this.plan.pullUp + 0.45
  }
  get exercise() {
    return yardCue(
      this.c,
      this.plan,
      this.pose,
      this.yardStep,
      this.readyToPark,
      this.shifts,
      this.drive.gear,
      this.drive.speed,
    )
  }
  get tip() {
    const T = this.tr.bind(this)
    if (this.wrong)
      return (
        this.routeAdvice ||
        T('Off route · rejoin the highlighted road safely', '偏離路線，請安全返回標示道路')
      )
    if (this.yard && this.c.mode !== 'mock') return this.exercise.label
    if (this.yard)
      return this.yardStep === 0
        ? T('1 · Three-point turn beyond the dashed line', '1 · 虛線後三手軚掉頭')
        : this.yardStep === 1
          ? this.c.van
            ? T('2 · Reverse into the left L-bay', '2 · 倒後泊入左邊 L 位')
            : T('2 · Parallel park on the left', '2 · 倒後泊入左邊 S 位')
          : T('Parking complete · join the road test', '泊車完成，開始路試')
    if (this.canFinish) return T('Stop here to finish', '在此停車完成路試')
    return this.manoeuvre.label
  }
  guide(touch = false) {
    const T = this.tr.bind(this),
      d = this.drive

    if (!d.running && touch) return T('Hold Clutch and tap Restart engine', '按住極力子，再點按重啟引擎')
    if (!d.running)
      return T('Stalled · hold Shift and press I to restart', '死火 · 按住 Shift 再按 I 重啟')
    if (d.hand && touch)
      return T(
        'Tap the circled P by the speedometer to release the handbrake',
        '點按車速旁的圓圈 P 放手掣',
      )
    if (d.hand) return T('Space · release handbrake', '空白鍵 · 放手掣')
    if (this.noticeEnd > this.time && (this.c.mode !== 'mock' || !d.gear)) return this.notice
    if (
      this.c.mode === 'guided' &&
      this.c.manual &&
      this.input.digitalClutch &&
      this.input.biteHold &&
      !this.input.clutch &&
      d.speed > 1.4
    )
      return touch
        ? T('Release Bite and hold Gas', '放開半聯動，按住油門')
        : T('Release B to engage the clutch · hold W to accelerate', '放開 B 接合極力子 · 按住 W 加速')
    if (
      !this.yard &&
      !this.moving &&
      this.practiceStart === undefined &&
      this.metres < 1 &&
      this.c.mode !== 'mock'
    ) {
      const mirror = observation(this.checks.right, this.time, standardTiming.mirror)
      const blind = observation(this.checks.rightBlind, this.time, standardTiming.blind)
      const items = [
        [mirror, T('Right mirror', '右鏡'), 'E'],
        [blind, T('Blind spot', '右盲點'), 'Shift+E'],
        [this.signal === 1 ? 'recent' : 'missing', T('Signal right', '右燈'), 'C'],
      ]
      if (items.every(([status]) => status === 'recent') && d.gear === 1)
        return touch
          ? this.c.manual
            ? T('Hold Bite and Gas to move off', '按住半聯動和油門起步')
            : T('Press Gas to move off', '按油門起步')
          : this.c.manual
            ? T('Hold B + W to move off', '按住 B + W 起步')
            : T('Press W or ↑ to move off', '按 W 或 ↑ 起步')
      return items
        .map(([status, label, key]) => {
          if (status === 'recent') return '✓ ' + label
          const cue = status === 'stale' ? T('Recheck ', '再望') : ''
          return cue + label + (touch ? '' : ' [' + key + ']')
        })
        .join(' · ')
    }
    if (this.c.mode !== 'guided') return ''
    if (this.yard) {
      const { detail, stage } = this.exercise
      if (!detail) return ''
      return !touch && (stage === 0 || stage === 4) ? detail + T(' · G overhead', ' · G 俯視') : detail
    }
    if (this.wrong) return T('Required route · ', '原定路線 · ') + this.manoeuvre.label
    const crossing = this.actors.find(
      (a) =>
        a.crossing !== undefined &&
        a.v > 0 &&
        forward(this.pose, a) > 0 &&
        forward(this.pose, a) < 40 &&
        Math.abs(lateral(this.pose, a)) < 9,
    )
    if (crossing)
      return crossing.crossing! < 0
        ? T('Pedestrian in the road · slow down and give way', '有人突然橫過馬路 · 減速讓路')
        : T('Pedestrian crossing · slow down and give way', '行人過路 · 減速讓路')
    const rider = this.actors.find(
      (a) =>
        a.kind === 'scooter' &&
        a.v > d.speed &&
        Math.cos(this.pose.a - a.a) > 0.9 &&
        forward(this.pose, a) > -14 &&
        forward(this.pose, a) < 4 &&
        Math.abs(lateral(this.pose, a)) > 1.4 &&
        Math.abs(lateral(this.pose, a)) < 4,
    )
    if (rider)
      return lateral(this.pose, rider) > 0
        ? T('Scooter on the right · check before moving out', '右方有電單車 · 駛出前望鏡及盲點')
        : T('Scooter on the left · check before moving over', '左方有電單車 · 靠左前望鏡及盲點')
    if (this.hazardPractice && this.progress < this.hazardPractice.crossing)
      return T('Watch both pavements · be ready to stop', '留意兩旁行人 · 準備停車')
    const k = this.control
    if (k && k.s - this.progress < 40) {
      return {
        stop: T('STOP · halt before the line', '停 · 在停車線前停定'),
        give: T('Give way · check for traffic', '讓路 · 留意來車'),
        box: T('Leave the yellow box clear', '勿阻塞黃格'),
        zebra: T('Check for pedestrians', '留意行人'),
        light: T('Check the traffic signal and exit', '留意燈號及出口'),
      }[k.kind]
    }
    if (
      this.actors.some(
        (b) =>
          (b.kind === 'van' || b.parkedAt !== undefined) &&
          !b.v &&
          forward(this.pose, b) > 0 &&
          forward(this.pose, b) < 35 &&
          Math.abs(lateral(this.pose, b)) < 4,
      )
    )
      return this.time - this.lastMotion > 60
        ? T('Still blocked? Pause to retry this section', '仍未能通過？可暫停再重試此路段')
        : T('Parked vehicle · check, signal and give way', '前方有停車 · 望鏡、打燈、讓路')
    if (!this.c.van && !this.wrong && this.signal === -1 && this.next?.dir === -1) {
      if (this.next.name === 'Hawthorn Road' && this.next.s - this.progress < 9)
        return T('Uphill left · look through the turn', '上斜左轉 · 望向出口')
      if (this.next.name === 'Blue Pool Road' && this.next.s - this.progress < 24)
        return T('Tight left · keep the exit clear', '急左彎 · 保持出口暢通')
    }
    const cue = this.manoeuvre
    if (cue.distance > 0 && cue.distance < 55 && cue.dir && this.signal !== cue.dir)
      return touch
        ? cue.dir < 0
          ? T('Check mirrors · tap ← to signal left', '望鏡 · 點按 ← 打左燈')
          : T('Check mirrors · tap → to signal right', '望鏡 · 點按 → 打右燈')
        : cue.dir < 0
          ? T('Check mirrors · Z left indicator', '望鏡 · Z 打左燈')
          : T('Check mirrors · C right indicator', '望鏡 · C 打右燈')
    return ''
  }
  tell(t: string) {
    this.notice = t
    this.noticeEnd = this.time + 3
  }
  record(item: string, grade: Grade, text: string, fix = '', gap = 3) {
    if ((this.cool.get(item) ?? -100) + gap > this.time) return
    this.cool.set(item, this.time)
    this.events.push({ item, time: this.time, street: this.road, text, fix, grade })
    if (grade !== 'good') this.tell(text)
  }
  indicate(s: number) {
    if (this.signal) {
      this.lastIndication = this.signal
      this.lastCancel = this.time
    }
    this.signal = this.signal === s ? 0 : s
    // Keep the original onset during the cancellation grace period.
    if (this.signal) {
      this.signalAt = this.time
      this.signalS = this.progress
    }
    this.peak = 0
    this.centredTime = 0
  }
  observe(v: View) {
    if (v !== 'front') this.checks[v] = this.time
  }
  change(n: number, digitalPress = false) {
    const d = this.drive
    if (!d.change(n, digitalPress)) {
      this.tell(this.tr('Check speed and depress clutch before shifting', '轉波前請檢查車速和踩極力子'))
      return
    }
  }
  evidence(timing = standardTiming): Evidence {
    const { time, signalAt, signalS } = this
    return {
      timing,
      time,
      signalAt,
      signalS,
      signal:
        this.signal === 0 && time - this.lastCancel < timing.cancel ? this.lastIndication : this.signal,
      checks: { ...this.checks },
    }
  }
  check(dir: number, what: string, needBlind = true, ev = this.evidence(), observationTime = ev.time) {
    const T = this.tr.bind(this),
      when = ev.time
    const issue =
      ev.signal === 0 && this.signal === dir && this.signalAt > when
        ? 'late'
        : signalIssue(
            dir,
            ev.signal,
            when - ev.signalAt,
            this.path.legs.some((l) => l.s > ev.signalS + 3 && l.s < this.progress - 10),
            ev.timing.lead,
          )
    const reason = {
      missing: T('Missing indicator', '沒有打燈'),
      wrong: T('Incorrect indicator', '方向燈錯誤'),
      late: T('Late signal', '太遲打燈'),
      early: T('Potentially misleading signal', '過早打燈'),
      ok: T('Correct signal', '方向燈正確'),
    }[issue]
    this.record(
      'indicator',
      issue === 'ok' ? 'good' : issue === 'early' ? 'note' : 'minor',
      what + ' · ' + reason,
      issue === 'ok'
        ? ''
        : T(
            'Indicate before changing course. Avoid signalling for an earlier junction.',
            '改變行車方向前打燈，避免誤導其他駕駛者。',
          ),
      0.8,
    )
    const side = dir > 0 ? 'right' : 'left',
      blind = dir > 0 ? 'rightBlind' : 'leftBlind'
    const mirrorStatus = observation(ev.checks[side], observationTime, ev.timing.mirror)
    const blindStatus =
      needBlind && !(dir < 0 && this.c.van)
        ? observation(ev.checks[blind], observationTime, ev.timing.blind)
        : 'recent'
    if (mirrorStatus !== 'recent' || blindStatus !== 'recent') {
      const stale = mirrorStatus !== 'missing' && blindStatus !== 'missing'
      this.record(
        'observation',
        'minor',
        what +
          ' · ' +
          (stale ? T('Check expired', '觀察已過時') : T('Check not recorded', '未有記錄觀察動作')),
        stale
          ? T(
              'You checked earlier. After waiting, look again just before moving.',
              '你較早前已觀察過。等候後，請在行動前再望一次。',
            )
          : T('Check the mirror and visible blind spot before steering.', '轉向前望鏡及檢查可見盲點。'),
        1,
      )
    }
  }
  traffic() {
    const a: Actor[] = [],
      path = this.path
    if (this.yard) {
      const y = yardLayout(this.c.van)
      for (const x of [-y.half - 0.15, y.half + 0.15])
        for (let z = y.turnStart; z <= y.end; z += 2) a.push(actor('cone', { x, z, a: 0 }))
      for (const side of [-1, 1])
        a.push(actor('cone', { x: y.half + 0.18, z: y.z + side * (y.opening / 2 + 0.18), a: 0 }))
    } else {
      const elapsed = this.time - this.trafficTick
      if (elapsed > 0) this.motion.capture(this.trafficTick, this.actors)
      this.trafficTick = this.time
      a.push(...this.parked, ...this.metered)
      if (path.van) {
        // Keep the turning van beyond the assessed finish, leaving the
        // through lanes clear. All three vans take part in collision checks.
        a.push(
          { ...actor('van', stadiumPoint(path, -5.25, -1.15, Math.PI / 2)), style: 2 },
          { ...actor('van', stadiumPoint(path, 18.6, 6.8, -2.077)), style: 1 },
          { ...actor('van', stadiumPoint(path, 20.6, -5.62)), style: 3 },
          actor('cone', stadiumPoint(path, 21.47, 5.53)),
          { ...actor('walker', stadiumPoint(path, 8.16, -8.84, 1.35)), style: 2, lift: 0.126 },
        )
      } else a.push(...hawthornParking())
      const people = this.pedestrians.step(
        path,
        this.pose,
        this.drive.speed,
        this.time,
        elapsed,
        this.actors,
      )
      this.midblock.step(this.pose, this.drive.speed, elapsed, this.actors, people)
      this.fleet.advance(
        path,
        this.pose,
        this.drive.speed,
        this.drive.v.width,
        this.progress,
        this.time,
        elapsed,
        a,
        people,
        this.inView,
        this.drive.v.length,
        this.native,
      )
    }
    this.actors = a
  }
  intervene(t: string) {
    if (this.blocked) return
    this.blocked = t
    this.drive.speed = 0
    this.record(
      'danger',
      'serious',
      t,
      this.tr('Reduce speed and leave room to stop.', '減速並預留停車距離。'),
      0,
    )
  }
  reset(s?: number, checkSpace = s === undefined) {
    // Retrying the return turn must leave room to choose a lane and stop
    // before the box, even if the van got halfway round the bend.
    const turn = this.path.linkReturn
    const retry =
      this.progress >= turn - 3 && this.progress <= turn + 22 ? turn - 26 : this.progress - 18
    this.progress = this.yard ? 6 : (s ?? Math.max(6, retry))
    if (this.yard) {
      const y = yardLayout(this.c.van)
      if (this.yardStep === 2) this.yardStep = 1
      this.pose = this.yardStep === 1 ? y.parkingStart : y.start
    } else this.pose = this.path.laneAt(this.progress)
    this.drive = new Drive(this.c)
    this.drive.hand = true
    this.assisted = true
    this.input = idleInput()
    this.blocked = ''
    this.wrong = false
    this.detourExit = undefined
    this.routeAdvice = ''
    this.signal = 0
    this.laneBase = lane
    this.reachedPullUp = false
    this.lastMotion = this.time
    this.shifts = []
    this.moving = false
    this.departure = this.practiceStart !== undefined && !this.yard
    this.lastTurn = -1
    this.lastStop = -1
    this.lost = 0
    this.committed = undefined
    this.headwayTime = 0
    this.pedestrians = new Pedestrians()
    this.midblock = new MidblockCrossing(
      this.path,
      this.trafficSeed,
      this.c.traffic ?? 'medium',
      this.parked,
      this.progress,
      this.hazardPractice?.crossing,
    )
    this.motion = new TrafficMotion()
    this.nextActor = this.time
    this.trafficTick = this.time
    this.fleet = new Fleet(this.trafficSeed, this.c.traffic)
    this.pendingTurn = undefined
    this.lastCancel = -9
    this.checks = { left: -99, right: -99, back: -99, leftBlind: -99, rightBlind: -99, front: 0 }
    this.traffic()
    // A checkpoint 18 m back can land inside the van the learner just passed.
    // Check the reset traffic before placing the learner, leaving room to pull out.
    if (!this.yard && checkSpace) {
      const { width, length } = this.drive.v
      while (
        this.progress > 6 &&
        this.actors.some(
          (a) => dist(a, this.pose) < 12 && clearance(this.pose, width, length + 4, a) < 0.25,
        )
      ) {
        this.progress = Math.max(6, this.progress - 1)
        this.pose = this.path.laneAt(this.progress)
      }
    }
  }
  practiseYard(step: 0 | 1) {
    if (!this.yard) this.roadCheckpoint = this.progress
    this.yardStep = step
    this.yard = true
    this.reset()
  }
  roadStart() {
    const helped = this.assisted
    const resume = this.roadCheckpoint
    this.roadCheckpoint = undefined
    this.yard = false
    // Restart stationary on the road, checking for a newly spawned obstruction.
    this.reset(resume ?? 6, resume !== undefined)
    if (resume !== undefined && resume > 6) this.departure = true
    this.assisted = helped
  }

  assessYard() {
    const y = yardLayout(this.c.van),
      p = this.pose,
      d = this.drive,
      T = this.tr.bind(this)
    if (this.blocked || this.yardStep === 2) return
    if (!insideYard(p, this.c, this.yardStep === 0)) {
      this.intervene(T('Outside the practice lane or bay', '超出練習車道或泊位'))
      return
    }
    // The first backwards step may already be outside the pull-up tolerance.
    if (this.yardStep === 1 && this.readyToPark) this.reachedPullUp = true
    const sign = Math.sign(d.speed)
    if (Math.abs(d.speed) > 0.05 && sign !== this.shifts.at(-1)) {
      if (this.yardStep === 0) {
        if (sign === -1 && Math.sin(p.a) < 0.5) {
          this.intervene(T('Turn right across the lane before reversing', '先右轉橫過車道再倒車'))
          return
        }
        if (sign !== [1, -1, 1][this.shifts.length] || (this.shifts.length > 0 && p.z < y.turnStart)) {
          this.intervene(T('Use forward, reverse, forward in the cone lane', '在雪糕筒之間兩前一後掉頭'))
          return
        }
      } else if (sign === -1 && !this.reachedPullUp) {
        // Let the learner stop and correct an early shift without using the attempt.
        return
      } else if (this.shifts.at(-1) === -1) {
        this.intervene(T('Reverse into the bay in one attempt', '須一次過倒後泊入車位'))
        return
      }
      this.shifts.push(sign)
    }
    if (this.yardStep === 0) {
      if (this.shifts.length >= 2 && p.z < y.turnStart) {
        this.intervene(T('Finish the turn before leaving the cones', '離開雪糕筒前完成掉頭'))
      } else if (this.shifts.length === 3 && p.x > 0 && Math.cos(p.a) < -0.96) {
        this.yardStep = 1
        this.shifts = []
        this.record('turn', 'good', T('Three-point turn complete', '三手軚完成'))
      }
    } else if (this.shifts.at(-1) === -1 && Math.abs(d.speed) < 0.05 && bayTest(p, this.c)) {
      this.yardStep = 2
      this.record('park', 'good', T('Parked inside bay', '泊位完成'))
    }
  }

  assessMotion(prior: number, previousPose?: Pose) {
    const p = this.path,
      v = this.drive.v,
      T = this.tr.bind(this),
      s = this.progress
    if (!this.departure && this.drive.speed > 0.38) {
      this.departure = true
      this.check(1, T('Moving off', '開車'), true, this.evidence({ ...standardTiming, lead: 0 }))
    }
    const k = p.nearest(this.pose, this.pose.a, s),
      all = p.nearest(this.pose, undefined, undefined, true)
    const width = all.seg.link ? half : p.widthAt(all.s, all.side)
    // At the end of the polyline, k.d includes the distance travelled beyond
    // the marker. Allow braking room along the remaining mapped carriageway.
    const headingError = Math.abs(angle(this.pose.a - k.seg.a))
    const routeWidth = p.widthAt(k.s, k.side) + 0.6
    // Only advance along this traversal. At shared junctions the closest
    // piece of asphalt can be over a kilometre earlier or later in the test.
    // The surveyed Blue Pool hairpin spans 30 m around a 4 m radius.
    const disconnected = Math.abs(k.s - s) > 40
    // At the return arrow the through lane and entry to the bend are
    // close enough for a straight-ahead van to project onto the turn.
    // Require the near opening before accepting the stadium-bound exit.
    const turnAt = p.linkReturn
    const missedReturn =
      s >= turnAt - 8 &&
      s < turnAt + 6 &&
      ((this.pose.x < 147 && this.pose.z >= 1276) || k.s > turnAt + 12)
    this.wrong =
      disconnected ||
      missedReturn ||
      (k.s === p.length
        ? Math.abs(k.side) > routeWidth ||
          headingError >= Math.PI / 3 ||
          forward(k.seg, this.pose) - k.seg.len > 12 ||
          !p.onRoad(this.pose)
        : k.d > routeWidth || headingError > 2.23)
    if (
      all.seg.oneWay &&
      Math.cos(this.pose.a - all.seg.a) < -0.63 &&
      this.km > 3 &&
      Math.abs(all.d) < half &&
      this.lost > 0.8
    )
      this.record(
        'oneway',
        'serious',
        T('Against one-way traffic', '逆線行車'),
        T('Check the direction of the arrows.', '留意地面箭嘴。'),
        20,
      )
    if (all.d > width + 1.6 && !p.onRoad(this.pose)) {
      const atEnd =
        (all.seg.link && dist(this.pose, p.detours[all.seg.leg].end) < 9) || s > p.length - 10 || s < 10
      if (atEnd) {
        this.blocked = T('End of modelled road', '模擬道路終點')
        this.drive.speed = 0
        this.record('boundary', 'note', this.blocked)
      } else this.intervene(T('Pavement or road boundary reached', '駛上行人路或超出路面'))
    }
    if (this.wrong) {
      this.committed = undefined
      this.lost += 1 / 120
      if (this.lost > 0.6) this.pendingTurn = undefined
      this.routeAdvice = ''
      if (all.seg.link) {
        const link = p.detours[all.seg.leg],
          turn = link.turns.find((t) => t.index >= link.segments.indexOf(all.seg))
        const left = Math.round(dist(this.pose, turn?.p ?? link.end))
        // Allow an assisted rejoin only for a connector that we entered
        // here and that rejoins the same leg ahead of the car.
        if (
          link.landing !== undefined &&
          link.landing > s &&
          link.landing < (this.next?.s ?? p.length) &&
          dist(p.at(s), link.segments[0]) < 16
        )
          this.detourExit = link.landing
        if (turn && left < 50)
          this.routeAdvice =
            (turn.dir < 0 ? T('Turn left', '左轉') : T('Turn right', '右轉')) + ' · ' + left + ' m'
        else if (this.detourExit !== undefined && link.landing === this.detourExit)
          this.routeAdvice = T('Continue to rejoin', '沿路返回') + ' · ' + left + ' m'
        else if (left < 60)
          this.routeAdvice = T('Practice boundary ahead · pause to retry', '即將到達邊界 · 暫停重試')
        if (Math.cos(this.pose.a - all.seg.a) < -0.7 && this.lost > 2 && this.km > 3)
          this.record(
            'orientation',
            'note',
            T('Check direction of travel', '檢查行車方向'),
            T('Return to the marked route when safe.', '安全時返回原定路線。'),
            45,
          )
      }
      if (missedReturn)
        this.routeAdvice = T(
          'Missed right turn before the island · pause to retry',
          '錯過安全島前的右轉 · 暫停後重試',
        )
      if (!this.routeAdvice) this.routeAdvice = T('Pause to retry this section', '暫停後重試此路段')
      if (this.lost > 1) this.record('route', 'note', T('Off route', '離開路線'), this.tip, 60)
      if (
        this.detourExit !== undefined &&
        this.lost > 1.2 &&
        dist(this.pose, p.at(this.detourExit)) < 8
      ) {
        const exit = p.nearest(this.pose, this.pose.a, this.detourExit)
        if (
          Math.abs(exit.s - this.detourExit) < 8 &&
          exit.d < half &&
          Math.abs(angle(exit.seg.a - this.pose.a)) < 1
        ) {
          this.progress = exit.s
          this.lost = 0
          this.laneBase = lane
          this.assisted = true
          this.detourExit = undefined
        }
      }
    } else {
      this.detourExit = undefined
      this.lost = 0
      this.progress = k.s
      this.side = k.side
    }
    if (!this.wrong) {
      const turn = p.legs.findIndex(
        (l, i) => i > 0 && l.dir && this.progress > l.s - 3 && prior <= l.s - 3,
      )
      if (turn >= 0 && turn !== this.lastTurn) {
        this.lastTurn = turn
        this.pendingTurn = {
          heading: p.at(p.legs[turn].s - 13).a,
          index: turn,
          evidence: this.evidence(),
        }
        this.laneBase = lane
      }
      if (this.pendingTurn) {
        const { index, evidence, heading } = this.pendingTurn,
          l = p.legs[index],
          turnAngle = angle(this.pose.a - heading)
        if (this.progress > l.s + 5 || Math.abs(turnAngle) > 0.65) {
          // Assess a turn only after observing the path actually taken.
          if (Math.abs(turnAngle) > 0.2 || this.progress > l.s + 5)
            this.check(
              Math.abs(turnAngle) > 0.35 ? Math.sign(turnAngle) : l.dir,
              T('Junction', '路口'),
              false,
              evidence,
            )
          this.pendingTurn = undefined
        }
      }
      const nearTurn = p.legs.some((l) => Math.abs(l.s - s) < 15)
      // The left slip narrows to one lane. Its centre is not a lane change.
      const slip = this.c.van && s > 478 && s < 535
      const out = this.laneBase === lane
      // Track how far the car actually moved out. Measuring the return from
      // the centreline can count the very next outward frame as moving back.
      if (!out) this.laneBase = Math.min(0, Math.max(this.laneBase, this.side))
      const departure = out ? this.side - lane : this.laneBase - this.side
      // Blue Pool's downhill lane wanders relative to the survey line.
      // Start a pass only for an obstruction ahead, or a move into the
      // right-hand lane at the fork. Keep tracking an established return.
      const downhill = !p.van && k.s >= 400 && k.seg.leg === 2
      const drifting =
        downhill &&
        out &&
        !(k.s >= 919 && this.side > 0) &&
        !this.actors.some((a) => a.parkedAt !== undefined && a.parkedAt >= k.s && a.parkedAt - k.s <= 30)
      if (nearTurn || slip || drifting || departure < 0.22) this.committed = undefined
      else if (departure >= 0.32 && this.km > 1) {
        this.committed ??= this.evidence(passingTiming)
        const returned = this.side < -0.95 && (departure >= 0.85 || this.side <= lane + 0.35)
        if (out ? departure >= 0.85 : returned) {
          // Keep checks made before steering and accept taps until the
          // movement is scored. A newer indicator replaces the earlier one.
          const first = this.committed
          const latest = this.evidence(passingTiming)
          const ev = latest.signal || latest.signalAt > first.signalAt ? latest : first
          this.check(
            out ? 1 : -1,
            out ? T('Moving out', '駛出') : T('Moving back', '駛入'),
            true,
            { ...ev, checks: latest.checks },
            first.time,
          )
          this.committed = undefined
          this.laneBase = out ? Math.min(0, this.side) : lane
        }
      }
      if (
        this.km > 1 &&
        this.side > lane + 0.12 &&
        [-1, 1].some((i) =>
          p.touchesMark(move(this.pose, (i * v.wheelbase) / 2, v.width / 2), 1001, 0.19),
        )
      )
        this.record(
          'solid',
          'serious',
          T('Double white line crossed', '越過雙白線'),
          T('Keep left of the solid line.', '保持在實線左邊。'),
          10,
        )
      if (
        !k.seg.oneWay &&
        this.side > 0 &&
        !nearTurn &&
        !this.actors.some((a) => !a.v && dist(a, this.pose) < 18) &&
        this.km > 4
      )
        this.record(
          'lane',
          'minor',
          T('Check lane position', '留意行車位置'),
          T('Keep left when clear.', '路面暢通時靠左。'),
          12,
        )
      // Check the actual wheel tracks, even when the nearest centreline
      // belongs to a different leg of the junction.
      if (
        this.km > 1 &&
        [-1, 1].some((axle) =>
          [-1, 1].some(
            (side) => !p.onRoad(move(this.pose, (axle * v.wheelbase) / 2, side * (v.width / 2 - 0.12))),
          ),
        )
      )
        this.record(
          'kerb',
          'minor',
          T('Too close to kerb', '太貼路邊'),
          T('Allow space for the wheels and mirrors.', '車輪和車鏡要預留空間。'),
          12,
        )
      if (
        this.drive.hand &&
        this.km === 0 &&
        this.side < 0 &&
        p.touchesMark(move(this.pose, 0, -v.width / 2), 1040, 0.9) &&
        this.progress < p.length - 12 &&
        !nearTurn &&
        !p.controls.some((c) => dist(this.pose, c) < 25) &&
        !this.actors.some((a) => dist(this.pose, a) < 18) &&
        this.moving
      )
        this.record(
          'stopping',
          'serious',
          T('Stopped on double yellow lines', '在雙黃線停車'),
          T('Choose a permitted place to pull over.', '在准許停車的位置靠左。'),
          30,
        )
      if (this.canFinish && this.km === 0) this.done = true
    }
    const nose = move(this.pose, v.length / 2)
    const back = previousPose ? move(previousPose, v.length / 2) : move(nose, -this.drive.speed / 120)
    const checkExit = (exit: Pose) => {
      const gaps = this.actors
        .filter(
          (a) => a.v < 1 && Math.abs(lateral(exit, a)) < (v.width + a.w) / 2 && forward(exit, a) > 0,
        )
        .map((a) => forward(exit, a) - a.l / 2)
      if (boxBlocked(Math.min(...gaps), v.length, false, false))
        this.record(
          'box',
          'serious',
          T('Yellow box exit blocked', '黃格出口受阻'),
          T('Wait for the entire vehicle to clear.', '確保有足夠空間駛離黃格。'),
        )
    }
    // Off the itinerary, estimate the exit along the entering vehicle's
    // heading. The normal practice slip stays outside the Leighton box.
    for (const { outline } of p.sideBoxes) {
      if (this.drive.speed <= 0 || !insideBox(nose, outline) || insideBox(back, outline)) continue
      let distance = 0
      while (distance < 40 && insideBox(move(nose, distance), outline)) distance += 0.05
      checkExit(move(nose, distance))
    }
    for (const c of p.physicalControls) {
      if (
        dist(this.pose, c) > 17 ||
        Math.cos(c.a - this.pose.a) < 0.5 ||
        (!c.line && Math.abs(lateral(c, nose)) > p.widthAt(c.s, lateral(c, nose)))
      )
        continue
      if (c.box) {
        // Enter when the front bumper crosses the painted polygon, including
        // skewed edges. Measure queue space along this traversal's exit lane.
        if (
          this.drive.speed > 0 &&
          Math.abs(this.progress - c.s) < 22 &&
          insideBox(nose, c.box.outline) &&
          !insideBox(back, c.box.outline)
        ) {
          const { turnExit, exit } = c.box
          if (turnExit && this.progress > exit) checkExit(turnExit)
          else if (turnExit && lateral(c, nose) > 0) checkExit(p.laneAt(exit))
          else checkExit(p.at(exit, lane))
        }
        continue
      }
      const crossing = p.crossings.find((x) => x.stop === c.s && x.kind <= 31)
      if (
        crossing &&
        this.km === 0 &&
        Math.abs(lateral(crossing.center, this.pose)) < 1.55 + v.length / 2 &&
        Math.abs(forward(crossing.center, this.pose)) < crossing.span / 2 + v.width / 2
      )
        this.record(
          'crossing',
          'serious',
          T('Crossing obstructed', '阻塞行人過路處'),
          T('Stop before the crossing.', '在行人過路處前停車。'),
          30,
        )
      let u = forward(c, nose),
        prev = u - (this.drive.speed / 120) * Math.cos(this.pose.a - c.a)
      // At the fork the other lane has its own stop bar. Score the
      // swept bumper against the finite, angled line visible to the driver.
      if (c.line) {
        const [[x, z], [ex, ez]] = c.line.ends
        const line = { x, z, a: Math.atan2(ex - x, ez - z) }
        const d = forward(line, nose)
        if (d < -v.width / 2 || d > Math.hypot(ex - x, ez - z) + v.width / 2) continue
        const approach = Math.sign(Math.sin(c.a - line.a))
        u = approach * lateral(line, nose)
        prev = approach * lateral(line, back)
      }
      if (c.kind === 'stop' && u <= 0.08 && u > -4 && Math.abs(this.drive.speed) < 0.04)
        this.lastStop = c.s
      if (u >= 0 && prev < 0 && this.drive.speed > 0) {
        if (c.kind === 'stop') {
          const ok = this.lastStop === c.s
          this.record(
            'stop',
            ok ? 'good' : 'serious',
            ok ? T('Full stop', '停定') : T('Missed STOP line', '未在停車線前停定'),
            ok ? '' : T('Stop completely behind the line.', '在停車線前完全停定。'),
          )
        }
        if (
          c.kind === 'give' &&
          this.actors.some((a) => {
            if (a.v <= 2) return false
            if (!c.line) {
              return (
                forward(c, a) > 2 &&
                forward(c, a) < 16 &&
                Math.abs(lateral(c, a)) < 2 &&
                Math.abs(Math.cos(c.a - a.a)) < 0.55
              )
            }
            // The two Caroline Hill merges meet moving traffic obliquely.
            // Look for converging footprints over the next two seconds.
            if (dist(nose, a) > 40 || Math.cos(this.pose.a - a.a) > 0.99) return false
            for (let step = 1; step <= 20; step++) {
              const t = step / 10
              const other = { ...a, ...move(a, a.v * t) }
              if (clearance(move(this.pose, this.drive.speed * t), v.width, v.length, other) < 0.3)
                return true
            }
            return false
          })
        )
          this.record(
            'give',
            'serious',
            T('Failed to yield', '未有讓路'),
            T('Wait for conflicting traffic to clear.', '待其他車輛駛過才開車。'),
          )
        if (c.kind === 'light' && stopRequired(phase(c.signalKey ?? c.s, this.time)))
          this.record(
            'red',
            'serious',
            T('Red light crossed', '衝紅燈'),
            T('Stop behind the signal line.', '在燈位停車線前停車。'),
          )
        if (
          c.kind === 'zebra' &&
          this.actors.some((a) => crossing && a.crossing === crossing.id && a.v > 0)
        )
          this.record(
            'zebra',
            'serious',
            T('Failed to yield at crossing', '未在斑馬線讓路'),
            T('Give way to pedestrians.', '讓行人先過。'),
          )
      }
    }
  }

  step() {
    if (this.blocked || this.done) return
    if (!this.native) throw Error('Driving requires the Unity physics bridge')
    const h = physicsInterval,
      d = this.drive,
      T = this.tr.bind(this)
    this.time += h
    const grade = this.yard ? 0 : this.path.grade(this.pose, d.v.wheelbase)
    if (
      this.input.digitalClutch &&
      d.assistAvailable &&
      (d.launched || this.input.throttle > 0 || this.input.brake > 0)
    )
      this.assisted = true
    const running = d.running,
      rate = this.native.powertrain(d, this.input, grade, h)
    if (running && !d.running)
      this.record(
        'stall',
        'minor',
        T('Engine stalled', '死火'),
        T('Hold the clutch and restart.', '踩下極力子重新啟動。'),
      )
    const previousPose = this.pose
    // Wheel speed measures distance along the slope. Map coordinates are horizontal.
    const dt = h / Math.hypot(1, grade)
    this.pose = this.native.advance(this.pose, d.v.wheelbase, d.speed * dt, rate * dt)
    this.metres += Math.abs(d.speed) * h
    if (Math.abs(d.speed) > 0.3) {
      this.moving = true
      this.lastMotion = this.time
    }
    if (this.signal && this.signal !== 2) {
      this.peak = Math.max(this.peak, this.signal * d.steer)
      // Releasing a steering key briefly centres the wheel between taps.
      // Count only uninterrupted straight travel after steering into the turn.
      const centred = Math.abs(d.steer) < 0.06 && Math.abs(this.input.steer) < 0.06
      this.centredTime = this.peak > 0.38 && centred && this.km > 1 ? this.centredTime + h : 0
      if (this.centredTime >= 0.75) this.indicate(0)
      else if (this.time - this.signalAt > 12 && Math.abs(this.progress - this.signalS) > 65)
        this.record(
          'cancel',
          'minor',
          T('Check your indicator', '請檢查方向燈'),
          T('Cancel after completing the manoeuvre.', '完成動作後關掉方向燈。'),
          30,
        )
    }
    if (this.time >= this.nextActor) {
      this.traffic()
      this.nextActor = this.time + trafficInterval
    }
    if (!this.yard) this.assessMotion(this.progress, previousPose)
    else this.assessYard()
    if (this.km > 50)
      this.record(
        'speed',
        'serious',
        T('Over 50 km/h', '超過時速 50 公里'),
        T('Observe the practice speed limit.', '留意練習路段車速限制。'),
        12,
      )
    if (d.speed < -0.35 && d.gear >= 0)
      this.record(
        'rollback',
        'minor',
        T('Rolling backwards', '溜後'),
        T('Use the handbrake on a slope.', '斜路使用手掣。'),
        6,
      )
    for (const b of this.actors) {
      if (dist(b, this.pose) > 22) continue
      const gap = this.distance(this.pose, d.v.width, d.v.length, b)
      if (gap < -0.02) {
        this.intervene(T('Contact · examiner intervened', '碰撞 · 考官介入'))
        break
      }
      if (
        this.km > 4 &&
        gap < (b.kind === 'cart' || (b.kind === 'walker' && (b.lift ?? 0) < 0.11) ? 1.1 : 0.3) &&
        b.kind !== 'cone'
      )
        this.record(
          'clearance',
          'minor',
          T('Close pass', '距離過近') + ' · ' + gap.toFixed(2) + ' m',
          T('Slow down and allow more room.', '減速及保持安全距離。'),
          7,
        )
    }
    const tailgating =
      d.speed > 4 &&
      this.actors.some(
        (b) =>
          b.kind !== 'cart' &&
          b.kind !== 'walker' &&
          b.v > 0 &&
          Math.cos(b.a - this.pose.a) > 0.9 &&
          forward(this.pose, b) > 0 &&
          Math.abs(lateral(this.pose, b)) < 1.7 &&
          forward(this.pose, b) - (b.l + d.v.length) * 0.5 < 2 * d.speed,
      )
    this.headwayTime = tailgating ? this.headwayTime + h : 0
    if (this.headwayTime > 1.1)
      this.record(
        'following',
        'minor',
        T('Following too closely', '跟車太貼'),
        T('Allow a two-second gap in good conditions.', '良好環境下保持兩秒距離。'),
        18,
      )
    this.coasting =
      this.c.manual && d.speed > 5 && (d.gear === 0 || d.clutch > 0.8) ? this.coasting + h : 0
    if (this.coasting > 3)
      this.record(
        'coasting',
        'minor',
        T('Coasting', '空波滑行'),
        T('Keep a suitable gear engaged.', '選用適當波檔。'),
        15,
      )

    if (this.time >= this.nextFrame || this.blocked || this.done) {
      this.frames.push(this.frame())
      this.nextFrame = this.time + 0.2
    }
  }
  displayFrame(remainder = 0): Frame {
    const frame = this.frame()
    if (!this.yard && !this.blocked && !this.done)
      frame.actors = this.motion.sample(this.actors, this.trafficTick, this.time + remainder)
    return frame
  }
  frame(): Frame {
    return {
      time: this.time,
      p: { ...this.pose },
      s: this.progress,
      speed: this.km,
      signal: this.signal,
      gear: this.drive.display,
      actors: this.actors,
      yard: this.yard,
      look: this.look,
      lookUp: this.lookUp,
      zoom: this.zoom === 1 ? undefined : this.zoom,
      rpm: this.drive.rpm,
      steer: this.drive.steer,
    }
  }
  report(): Report {
    return {
      c: this.c,
      when: this.startTime,
      trafficSeed: this.trafficSeed,
      time: this.time,
      metres: this.metres,
      done: this.done,
      assisted: this.assisted,
      failed: result(this.events),
      frames: this.frames,
      events: this.events,
    }
  }
}
