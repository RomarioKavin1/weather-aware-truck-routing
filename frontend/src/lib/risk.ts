import type { HeatMetric, LevelName } from '../api/types'

export const LEVELS: LevelName[] = ['LOW', 'MODERATE', 'HIGH', 'SEVERE', 'NO_TRAVEL']

export const LEVEL_COLOR: Record<LevelName, string> = {
  LOW: '#2E8B57',
  MODERATE: '#E0B000',
  HIGH: '#EF6C00',
  SEVERE: '#C62828',
  NO_TRAVEL: '#6A1B9A',
  UNKNOWN: '#9AA0A6',
}

export const LEVEL_LABEL: Record<LevelName, string> = {
  LOW: 'Low',
  MODERATE: 'Moderate',
  HIGH: 'High',
  SEVERE: 'Severe',
  NO_TRAVEL: 'No Travel',
  UNKNOWN: 'No forecast',
}

/** Colour ramps for the heatmap: [value, colour] stops. */
export const METRIC_RAMP: Record<HeatMetric, { stops: [number, string][]; unit: string; label: string }> = {
  risk: {
    label: 'Weather risk',
    unit: '',
    stops: LEVELS.map((l, i) => [i, LEVEL_COLOR[l]] as [number, string]),
  },
  wind: {
    label: 'Wind speed',
    unit: 'mph',
    stops: [[0, '#d6ecf3'], [15, '#7fc4d8'], [25, '#E0B000'], [35, '#EF6C00'], [45, '#C62828'], [55, '#6A1B9A']],
  },
  rain: {
    label: 'Rain',
    unit: 'in/hr',
    stops: [[0, '#e3f2fd'], [0.05, '#90caf9'], [0.1, '#42a5f5'], [0.25, '#1565c0'], [0.5, '#0d2c6b'], [1, '#6A1B9A']],
  },
  snow: {
    label: 'Snowfall',
    unit: 'in/hr',
    stops: [[0, '#eceff1'], [0.1, '#b3e5fc'], [0.5, '#4fc3f7'], [1, '#0288d1'], [2, '#3949ab'], [3, '#6A1B9A']],
  },
}

/** Values at which the heatmap is fully opaque (below fades out, so calm areas stay quiet). */
export const METRIC_VISIBLE_AT: Record<HeatMetric, number> = { risk: 2, wind: 35, rain: 0.25, snow: 1 }

export function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60)
  const h = Math.floor(m / 60)
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`
}

/** Level colours for text: the same hues, adjusted per theme to stay readable (≥4.5:1). Defined in index.css. */
export const LEVEL_INK: Record<LevelName, string> = {
  LOW: 'var(--lvl-low)',
  MODERATE: 'var(--lvl-moderate)',
  HIGH: 'var(--lvl-high)',
  SEVERE: 'var(--lvl-severe)',
  NO_TRAVEL: 'var(--lvl-no-travel)',
  UNKNOWN: 'var(--lvl-unknown)',
}
