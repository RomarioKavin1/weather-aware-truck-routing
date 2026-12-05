import type { Route } from '../api/types'

export interface TruckPosition {
  lon: number
  lat: number
  mile: number
  arrived: boolean
}

/** Where the truck is `seconds` after departure, interpolated along the route's track. */
export function positionAt(route: Route, seconds: number): TruckPosition | null {
  const track = route.track
  if (!track.length) return null
  const last = track[track.length - 1]
  if (seconds >= last[2]) return { lon: last[0], lat: last[1], mile: last[3], arrived: true }
  if (seconds <= 0) return { lon: track[0][0], lat: track[0][1], mile: 0, arrived: false }
  let lo = 0
  let hi = track.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (track[mid][2] <= seconds) lo = mid
    else hi = mid
  }
  const p = track[lo]
  const q = track[hi]
  const span = q[2] - p[2]
  // span is 0 while the truck is parked (rest break): stay at p.
  const f = span > 0 ? (seconds - p[2]) / span : 0
  return {
    lon: p[0] + (q[0] - p[0]) * f,
    lat: p[1] + (q[1] - p[1]) * f,
    mile: p[3] + (q[3] - p[3]) * f,
    arrived: false,
  }
}

/** Seconds after departure at which the truck passes `mile` (first time, if it rests there). */
export function secondsAtMile(route: Route, mile: number): number {
  const track = route.track
  if (!track.length) return 0
  if (mile <= 0) return 0
  const last = track[track.length - 1]
  if (mile >= last[3]) return last[2]
  let lo = 0
  let hi = track.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (track[mid][3] < mile) lo = mid
    else hi = mid
  }
  const p = track[lo]
  const q = track[hi]
  const span = q[3] - p[3]
  return span > 0 ? p[2] + ((mile - p[3]) / span) * (q[2] - p[2]) : p[2]
}

export interface RibbonStop {
  from: number // fraction of the timeline, 0..1
  to: number
  level: Route['segments'][number]['level'] | null // null = after arrival
}

/**
 * The route's risk laid out in time over a `hours`-long timeline: each segment
 * spans the hours the truck spends on it. Rest breaks stretch the segment the
 * truck is parked on. After arrival the timeline is empty (level null).
 */
export function riskRibbon(route: Route, hours: number): RibbonStop[] {
  const total = hours * 3600
  const out: RibbonStop[] = []
  for (const s of route.segments) {
    const from = secondsAtMile(route, s.from_mile) / total
    const to = secondsAtMile(route, s.to_mile) / total
    if (from >= 1) break
    out.push({ from, to: Math.min(to, 1), level: s.level })
  }
  const end = out.length ? out[out.length - 1].to : 0
  if (end < 1) out.push({ from: end, to: 1, level: null })
  return out
}
