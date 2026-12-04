export type LevelName = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE' | 'NO_TRAVEL' | 'UNKNOWN'

export interface Place {
  label: string
  lat: number
  lon: number
}

export interface PlanRequest {
  origin: Place
  destination: Place
  departure_local: string | null // "YYYY-MM-DDTHH:mm" on the origin's wall clock; null = leave now
  weight_lb: number
  interval_mi: 10 | 25 | 50
  hos: boolean
}

export interface Checkpoint {
  mile: number
  lat: number
  lon: number
  eta_utc: string
  hours_from_departure: number
  eta_local: string
  eta_tz: string
  wind_mph: number | null
  gust_mph: number | null
  rain_in_hr: number | null
  snow_in_hr: number | null
  level: LevelName
  reasons: string[]
}

export interface Segment {
  from_mile: number
  to_mile: number
  level: LevelName
}

export interface Route {
  id: string
  name: string
  source: 'provider' | 'generated'
  tags: string[]
  geometry: [number, number][]
  distance_mi: number
  drive_s: number
  elapsed_s: number
  arrival_utc: string
  arrival_local: string
  arrival_tz: string
  summary: {
    miles_by_level: Record<LevelName, number>
    avg_risk: number
    max_level: LevelName
  }
  rank: number
  recommended: boolean
  checkpoints: Checkpoint[]
  segments: Segment[]
  track: [number, number, number, number][] // lon, lat, seconds from departure, mile
}

export interface HeatCell {
  lat: number
  lon: number
  r: number[] // risk level per hour, -1 = no forecast
  w: (number | null)[]
  p: (number | null)[]
  s: (number | null)[]
}

export interface DepartureHour {
  delay_h: number
  route_id: string // best route at this departure
  worst_level: LevelName
  no_travel_mi: number
  unknown_mi: number
  severe_mi: number
  high_mi: number
}

export interface DepartureAdvice {
  suggested: {
    delay_h: number
    departure_local_iso: string
    departure_local: string
    departure_tz: string
    route_id: string
    miles_by_level: Record<LevelName, number>
    reason: string
  } | null
  by_hour: DepartureHour[] // delay 0 (as planned) to 24 h
}

export interface Plan {
  request: { origin: Place; destination: Place; weight_lb: number; interval_mi: number; hos: boolean }
  departure_utc: string
  departure_local_iso: string // "YYYY-MM-DDTHH:mm", origin wall clock
  departure_local: string
  departure_tz: string
  origin_tz: string
  recommended_route_id: string
  all_no_travel: boolean
  explanation: string[]
  departure_advice: DepartureAdvice | null // null when the recommended route has no High+ miles
  routes: Route[]
  heatmap: { start_utc: string; hours: number; cell_deg: number; cells: HeatCell[] }
  warnings: string[]
  meta: { weather_locations: number; cached: boolean; sources: Record<string, string> }
}

export type HeatMetric = 'risk' | 'wind' | 'rain' | 'snow'
