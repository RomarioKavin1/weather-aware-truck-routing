/**
 * Shareable trip links: the query string on `/` that reproduces a plan.
 *
 *   ?from=lat,lon,label &to=lat,lon,label   places (labels may contain commas)
 *   &dep=YYYY-MM-DDTHH:mm                   origin-local departure; omitted = leave now
 *   &w=42000 &i=25 &hos=1                   load (lb), checkpoint interval, rest breaks (omitted = off)
 *   &r=B &m=wind &t=12.5                    view: selected route, heatmap layer, timeline hours
 *
 * Parsing never throws: a parameter that is missing or invalid is left out.
 */
import type { HeatMetric, Place, PlanRequest } from '../api/types'
import { MAX_WEIGHT_LB, MIN_WEIGHT_LB, type Interval } from './tripForm'

export interface LinkView {
  r?: string
  m?: HeatMetric
  t?: number
}

export interface TripLink {
  trip: Partial<PlanRequest>
  view: LinkView
}

const INTERVALS: Interval[] = [10, 25, 50]
const METRICS: HeatMetric[] = ['risk', 'wind', 'rain', 'snow']
const MAX_T = 48

function num(s: string | null): number | undefined {
  if (s === null || s.trim() === '') return undefined
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}

function parsePlace(s: string | null): Place | undefined {
  if (!s) return undefined
  const a = s.indexOf(',')
  const b = a < 0 ? -1 : s.indexOf(',', a + 1)
  const lat = num(a < 0 ? s : s.slice(0, a))
  const lon = num(a < 0 ? null : s.slice(a + 1, b < 0 ? undefined : b))
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined
  const label = b < 0 ? '' : s.slice(b + 1).trim()
  return { lat, lon, label: label || `${lat}, ${lon}` }
}

function parseDeparture(s: string | null): string | undefined {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) return undefined
  return s
}

export function parseTripLink(search: string): TripLink {
  const q = new URLSearchParams(search)
  const trip: Partial<PlanRequest> = {}
  const view: LinkView = {}

  const origin = parsePlace(q.get('from'))
  const destination = parsePlace(q.get('to'))
  if (origin) trip.origin = origin
  if (destination) trip.destination = destination
  const dep = parseDeparture(q.get('dep'))
  trip.departure_local = dep ?? null
  const w = num(q.get('w'))
  if (w !== undefined && w >= MIN_WEIGHT_LB && w <= MAX_WEIGHT_LB) trip.weight_lb = w
  const i = num(q.get('i'))
  if (INTERVALS.includes(i as Interval)) trip.interval_mi = i as Interval
  trip.hos = q.get('hos') === '1' // omitted = off

  const r = q.get('r')
  if (r && /^[A-Z]$/.test(r)) view.r = r
  const m = q.get('m')
  if (METRICS.includes(m as HeatMetric)) view.m = m as HeatMetric
  const t = num(q.get('t'))
  if (t !== undefined && t >= 0 && t <= MAX_T) view.t = t
  return { trip, view }
}

/** A link has enough to plan by itself when it names both places and a load. */
export function isCompleteTrip(trip: Partial<PlanRequest>): trip is Pick<PlanRequest, 'origin' | 'destination' | 'weight_lb'> & Partial<PlanRequest> {
  return !!trip.origin && !!trip.destination && trip.weight_lb !== undefined
}

const coord = (n: number) => String(Number(n.toFixed(5)))
const place = (p: Place) => `${coord(p.lat)},${coord(p.lon)},${p.label}`

/** The query string (with leading "?") for a trip and view. */
export function buildTripLink(req: PlanRequest, view: LinkView = {}): string {
  const q = new URLSearchParams()
  q.set('from', place(req.origin))
  q.set('to', place(req.destination))
  if (req.departure_local) q.set('dep', req.departure_local)
  q.set('w', String(req.weight_lb))
  q.set('i', String(req.interval_mi))
  if (req.hos) q.set('hos', '1')
  if (view.r) q.set('r', view.r)
  if (view.m && view.m !== 'risk') q.set('m', view.m)
  if (view.t) q.set('t', String(Math.round(view.t * 10) / 10))
  return `?${q}`
}
