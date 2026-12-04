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
