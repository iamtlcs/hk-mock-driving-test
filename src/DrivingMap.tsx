import { useMemo } from 'react'
import type { Session } from './sim'
import { clamp, dist, type Pose } from './world'

const point = (p: Pose) => p.x.toFixed(1) + ',' + (-p.z).toFixed(1)
const rotate = (p: Pose) => 'translate(' + point(p) + ') rotate(' + (p.a * 180) / Math.PI + ')'

// Heading up. Context roads stay grey, even when another leg of this
// test takes them. Draw only the current traversal in driving order.
export function DrivingMap({ s }: { s: Session }) {
  const { path, pose, progress, wrong } = s
  const roads = useMemo(
    () => path.roads.map((k) => 'M' + point(k) + 'L' + k.end.x + ',' + -k.end.z).join(' '),
    [path],
  )
  const range = clamp((s.manoeuvre.distance + 35) * 1.62, 84, 196)
  const here = path.laneAt(progress)
  const size = wrong ? clamp(dist(here, pose) * 2.8, range, 500) : range
  const scale = size / 160
  const end = path.length - 10
  const start = Math.min(progress, end)
  const goal = Math.min(start + size, end)
  const active: Pose[] = []
  for (let t = start; t < goal; t += 2) active.push(path.laneAt(t))
  active.push(path.laneAt(goal))
  const line = active.map(point).join(' ')
  const offset = wrong ? 80 : 103
  return (
    <svg className="map" viewBox="0 0 160 160" aria-hidden="true">
      <g
        transform={
          'translate(80 ' +
          offset +
          ') scale(' +
          1 / scale +
          ') rotate(' +
          (-pose.a * 180) / Math.PI +
          ') translate(' +
          -pose.x +
          ' ' +
          pose.z +
          ')'
        }
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d={roads} stroke="#576476" strokeWidth={7 * scale} />
        <polyline points={line} stroke="#0d1622" strokeWidth={11 * scale} />
        <polyline points={line} stroke="#ffce45" strokeWidth={7 * scale} />
        {[25, 54, 83].map((d) => {
          const t = start + d * scale
          if (t >= goal - 5 * scale) return null
          return (
            <path
              key={d}
              transform={rotate(path.laneAt(t)) + ' scale(' + scale + ')'}
              d="M-4 3L0 -2L4 3"
              stroke="#332307"
              strokeWidth="2.6"
            />
          )
        })}
        {wrong && (
          <circle
            cx={here.x}
            cy={-here.z}
            r={6 * scale}
            fill="#ff8a55"
            stroke="white"
            strokeWidth={2 * scale}
          />
        )}
        {goal === end && (
          <g
            transform={'translate(' + point(path.laneAt(end)) + ') scale(' + scale + ')'}
            stroke="#fff"
            strokeWidth="2"
          >
            <path d="M0 0V-19H13V-9H0" fill="#16ac91" />
          </g>
        )}
      </g>
      <path
        transform={'translate(80 ' + offset + ')'}
        d="M0 -13 L10 10 0 6 -10 10Z"
        stroke="#0c141e"
        strokeWidth="2"
        fill={wrong ? '#ff9762' : 'white'}
      />
    </svg>
  )
}
