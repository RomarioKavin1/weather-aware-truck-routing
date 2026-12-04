import type { Place, Plan, PlanRequest } from '../api/types'

export type Interval = 10 | 25 | 50

/** The trip form's state. Owned by App so it can be filled from a link or re-run with a new departure. */
export interface TripForm {
  origin: Place | null
  destination: Place | null
  departure: string // "YYYY-MM-DDTHH:mm" on the origin's wall clock; '' = leave now
  weight: string
  interval: Interval
  hos: boolean
}

export const EMPTY_FORM: TripForm = { origin: null, destination: null, departure: '', weight: '42000', interval: 25, hos: false }

export const MIN_WEIGHT_LB = 1000
export const MAX_WEIGHT_LB = 120000

/** Field errors the form can detect without the server. Empty when the form can be submitted. */
export function formErrors(form: TripForm): Record<string, string> {
  const errors: Record<string, string> = {}
  const w = Number(form.weight)
  if (!form.origin) errors.origin = 'Choose an origin'
  if (!form.destination) errors.destination = 'Choose a destination'
  if (!form.weight || !Number.isFinite(w) || w < MIN_WEIGHT_LB || w > MAX_WEIGHT_LB)
    errors.weight_lb = 'Enter 1,000 – 120,000 lb'
  return errors
}

/** Only call on a form without `formErrors`. */
export function requestFromForm(form: TripForm): PlanRequest {
  return {
    origin: form.origin!, destination: form.destination!, departure_local: form.departure || null,
    weight_lb: Number(form.weight), interval_mi: form.interval, hos: form.hos,
  }
}

/** The form for a request; fields a partial request (e.g. from a link) lacks keep their defaults. */
export function formFromRequest(req: Partial<PlanRequest>): TripForm {
  return {
    origin: req.origin ?? EMPTY_FORM.origin,
    destination: req.destination ?? EMPTY_FORM.destination,
    departure: req.departure_local ?? '',
    weight: req.weight_lb !== undefined ? String(req.weight_lb) : EMPTY_FORM.weight,
    interval: req.interval_mi ?? EMPTY_FORM.interval,
    hos: req.hos ?? EMPTY_FORM.hos,
  }
}

/** The request that reproduces `plan`, with its departure pinned (so "leave now" doesn't drift). */
export function requestFromPlan(plan: Plan, departure_local: string | null = plan.departure_local_iso): PlanRequest {
  const r = plan.request
  return {
    origin: r.origin, destination: r.destination, departure_local,
    weight_lb: r.weight_lb, interval_mi: r.interval_mi as Interval, hos: r.hos,
  }
}

/** Tomorrow at `hour`:00 on the wall clock of `timeZone`, as "YYYY-MM-DDTHH:00". */
function tomorrowAt(hour: number, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(Date.now() + 24 * 3600_000))
  return `${day}T${String(hour).padStart(2, '0')}:00`
}

/**
 * Demo trip, keeping the current interval and rest-break settings. Chosen because
 * the forecast showed heavy rain on one of its routes; change it to any corridor
 * with interesting weather on the day you demo.
 */
export function exampleForm(current: TripForm): TripForm {
  return {
    ...current,
    origin: { label: 'Dallas, Texas, US', lat: 32.7767, lon: -96.797 },
    destination: { label: 'Memphis, Tennessee, US', lat: 35.1495, lon: -90.049 },
    weight: '42000',
    departure: tomorrowAt(11, 'America/Chicago'),
  }
}
