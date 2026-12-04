import type { Route } from '../api/types'

const R_MI = 3958.8

function haversineMi(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180
  const dLat = (b[1] - a[1]) * toRad
  const dLon = (b[0] - a[0]) * toRad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * R_MI * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Cut the route line into one LineString per risk segment so the selected
 * route can be coloured by level. Segment miles are measured on the full
 * route; the simplified display line is slightly shorter, so miles are scaled.
 * Adjacent segments with the same level are merged.
 */
export function splitBySegments(route: Route): GeoJSON.FeatureCollection {
  const coords = route.geometry
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversineMi(coords[i - 1], coords[i]))
  const scale = cum[cum.length - 1] / (route.distance_mi || 1)

  const merged: { from: number; to: number; level: string }[] = []
  for (const s of route.segments) {
    const last = merged[merged.length - 1]
    if (last && last.level === s.level) last.to = s.to_mile
    else merged.push({ from: s.from_mile, to: s.to_mile, level: s.level })
  }

  const pointAt = (mile: number): [number, number] => {
    const i = cum.findIndex((c) => c >= mile)
    if (i === -1) return coords[coords.length - 1] // past the end (rounding)
    if (i === 0) return coords[0]
    const f = (mile - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
    return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f,
      coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f]
  }

  const features: GeoJSON.Feature[] = merged.map((seg) => {
    const a = seg.from * scale
    const b = seg.to * scale
    const line: [number, number][] = [pointAt(a)]
    for (let i = 0; i < coords.length; i++) if (cum[i] > a && cum[i] < b) line.push(coords[i])
    line.push(pointAt(b))
    return { type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: { level: seg.level } }
  })
  return { type: 'FeatureCollection', features }
}
