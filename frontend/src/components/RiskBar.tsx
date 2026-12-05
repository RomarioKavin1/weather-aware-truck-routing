import Box from '@mui/material/Box'
import Tooltip from '@mui/material/Tooltip'
import type { LevelName } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL } from '../lib/risk'

const ORDER: LevelName[] = ['LOW', 'MODERATE', 'HIGH', 'SEVERE', 'NO_TRAVEL', 'UNKNOWN']

/** Stacked bar: share of the route's miles at each risk level. */
export function RiskBar({ miles }: { miles: Record<LevelName, number> }) {
  const total = ORDER.reduce((s, k) => s + (miles[k] ?? 0), 0) || 1
  return (
    <Box
      role="img"
      aria-label={ORDER.filter((k) => miles[k] > 0).map((k) => `${LEVEL_LABEL[k]} ${miles[k].toFixed(0)} mi`).join(', ')}
      sx={{ display: 'flex', gap: '2px', height: 4, borderRadius: 2, overflow: 'hidden' }}
    >
      {ORDER.filter((k) => miles[k] > 0).map((k) => (
        <Tooltip key={k} title={`${LEVEL_LABEL[k]}: ${miles[k].toFixed(1)} mi`}>
          <Box sx={{ width: `${(miles[k] / total) * 100}%`, minWidth: 3, bgcolor: LEVEL_COLOR[k], borderRadius: 2 }} />
        </Tooltip>
      ))}
    </Box>
  )
}
