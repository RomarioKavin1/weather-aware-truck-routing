import { describe, expect, it } from 'vitest'
import type { PlanRequest } from '../api/types'
import { buildTripLink, isCompleteTrip, parseTripLink } from './shareLink'

const REQ: PlanRequest = {
  origin: { lat: 32.7767, lon: -96.797, label: 'Dallas, Texas, US' },
  destination: { lat: 35.1495, lon: -90.049, label: 'Memphis, Tennessee, US' },
  departure_local: '2026-12-05T11:00',
  weight_lb: 42000,
  interval_mi: 10,
  hos: true,
}

describe('share links', () => {
  it('round-trips a trip and view', () => {
    const { trip, view } = parseTripLink(buildTripLink(REQ, { r: 'C', m: 'wind', t: 20 }))
    expect(trip).toEqual(REQ)
    expect(view).toEqual({ r: 'C', m: 'wind', t: 20 })
  })

  it('keeps labels with commas and ampersands intact', () => {
    const req = { ...REQ, origin: { lat: 40.7, lon: -74, label: 'Smith & Sons, Dock 4, Newark, NJ' } }
    const link = buildTripLink(req)
    expect(link).not.toContain('& ')
    expect(parseTripLink(link).trip.origin).toEqual(req.origin)
  })

  it('treats a missing dep as "leave now" and omitted hos as off', () => {
    const { trip } = parseTripLink(buildTripLink({ ...REQ, departure_local: null, hos: false }))
    expect(trip.departure_local).toBeNull()
    expect(trip.hos).toBe(false)
    expect(isCompleteTrip(trip)).toBe(true)
  })

  it('ignores invalid values instead of failing', () => {
    const { trip, view } = parseTripLink(
      '?from=91,-96.8,North&to=35.1,abc,Memphis&dep=2026-13-45T99:00&w=-5&i=33&hos=yes&r=route&m=heat&t=60',
    )
    expect(trip).toEqual({ departure_local: null, hos: false })
    expect(view).toEqual({})
    expect(isCompleteTrip(trip)).toBe(false)
  })

  it('keeps valid parameters next to invalid ones', () => {
    const link = buildTripLink(REQ, { t: 12.34 }) + '&i=33'
    const { trip, view } = parseTripLink(link)
    expect(trip.interval_mi).toBe(10) // first "i" wins; the appended garbage is ignored
    expect(view.t).toBe(12.3)
    expect(parseTripLink('?from=1,2&to=3,4,B&w=30000').trip.origin).toEqual({ lat: 1, lon: 2, label: '1, 2' })
  })

  it('needs both places and a load to plan', () => {
    expect(isCompleteTrip(parseTripLink('?from=1,2,A&w=30000').trip)).toBe(false)
    expect(isCompleteTrip(parseTripLink('').trip)).toBe(false)
  })
})
