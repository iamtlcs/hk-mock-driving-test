import { createScene } from '../src/scene'
import { Session } from '../src/sim'
import { defaults } from '../src/world'

const button = document.querySelector('button')!
const status = document.querySelector('output')!
const results = document.querySelector('tbody')!
const clip = document.querySelector<HTMLElement>('#clip')!
const screen = document.querySelector<HTMLElement>('#screen')!
function fit() {
  const ratio = Math.min(1, clip.clientWidth / 900)
  screen.style.transform = 'scale(' + ratio + ')'
  clip.style.height = 625 * ratio + 'px'
}
window.addEventListener('resize', fit)
fit()
const canvas = (id: string) => document.querySelector<HTMLCanvasElement>('#' + id)!
const screens = {
  front: canvas('front'),
  left: canvas('left'),
  right: canvas('right'),
  back: canvas('back'),
}
const config = { ...defaults, manual: false, van: true, resolutionCap: 900, renderingDistance: 200 }
function tape() {
  const session = new Session(config, 482)
  return Array.from({ length: 451 }, (_, i) => {
    session.time = i / 30
    session.progress = 482 + Math.min(12, i / 20)
    session.pose = session.path.laneAt(session.progress)
    session.drive.speed = i < 240 ? 1.5 : 0
    session.traffic()
    return structuredClone(session.frame())
  })
}
async function run(unity: boolean, frames: ReturnType<typeof tape>) {
  const name = unity ? 'Unity' : 'Babylon.js'
  status.value = name + ' · loading'
  const start = performance.now()
  const times: number[] = []
  let first = 0,
    begin = 0
  const view = createScene(config, screens, {
    unity: unity ? screens : undefined,
    frame() {
      const now = performance.now()
      if (!first) first = now
      if (begin) times.push(now)
    },
  })
  let hidden = false
  const onHide = () => {
    hidden ||= document.hidden
  }
  document.addEventListener('visibilitychange', onHide)
  try {
    while (true) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      if (hidden) throw Error('Tab hidden. Run again in the foreground.')
      if (now - start > 120000 || view.failed())
        throw Error(name + ' did not finish. Check the local build and WebGL.')
      if (!begin && !view.prepare(frames[0]) && now - start < 4500) continue
      if (!view.ready()) continue
      if (!begin && first && now - first > 3000) begin = now
      const elapsed = begin ? now - begin : 0
      if (begin) status.value = name + ' · ' + Math.ceil(Math.max(0, 15000 - elapsed) / 1000) + ' s left'
      if (elapsed >= 15000 && times.length >= 3) break
      view.draw(frames[Math.min(450, Math.floor(elapsed * 0.03))])
    }
    const gaps = times
      .slice(1)
      .map((t, i) => t - times[i])
      .sort((a, b) => b - a)
    const slow = gaps.slice(0, Math.ceil(gaps.length * 0.01))
    const fps = (a: number[]) => ((1000 * a.length) / a.reduce((sum, n) => sum + n, 0)).toFixed(1)
    const row = results.insertRow()
    for (const text of [
      name,
      String(times.length),
      fps(gaps),
      gaps.length >= 100 ? fps(slow) : '—',
      gaps[Math.floor(gaps.length * 0.05)].toFixed(1),
      ((first - start) / 1000).toFixed(1) + ' s',
    ])
      row.insertCell().textContent = text
  } finally {
    document.removeEventListener('visibilitychange', onHide)
    view.dispose()
  }
}
button.onclick = async () => {
  button.disabled = true
  results.replaceChildren()
  try {
    const frames = tape()
    await run(false, frames)
    await run(true, frames)
    status.value = 'Complete'
  } catch (e) {
    status.value = String(e)
  } finally {
    button.disabled = false
  }
}
