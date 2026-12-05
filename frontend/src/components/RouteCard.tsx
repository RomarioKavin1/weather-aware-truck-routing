import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { LevelName, Route } from '../api/types'
import { LEVEL_INK, LEVEL_LABEL, formatDuration } from '../lib/risk'
import { nums } from '../theme'
import { RiskBar } from './RiskBar'

interface Props {
  route: Route
  selected: boolean
  hos: boolean
  onSelect: () => void
}

const RISKY: LevelName[] = ['NO_TRAVEL', 'SEVERE', 'HIGH']

/** "Sun 06 Dec 08:56" → "Sun 08:56": the trip is under a week, so weekday + time is unambiguous. */
const arrival = (local: string) => {
  const p = local.split(' ')
  return p.length === 4 ? `${p[0]} ${p[3]}` : local
}

/** One route as a selectable row: letter, facts, risk ribbon, and the miles that matter. */
export function RouteCard({ route, selected, hos, onSelect }: Props) {
  const m = route.summary.miles_by_level
  const risky = RISKY.filter((k) => m[k] > 0)
  const worst = route.summary.max_level
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={selected}
      sx={{
        display: 'grid', gridTemplateColumns: '28px 1fr', columnGap: 1.25, width: '100%', textAlign: 'left',
        px: 1.25, py: 1.25, borderRadius: '10px', alignItems: 'start',
        bgcolor: selected ? 'action.selected' : 'transparent',
        transition: 'background-color 200ms var(--ease-out)',
        '&:hover': { bgcolor: selected ? 'action.selected' : 'action.hover' },
      }}
    >
      <Box
        sx={{
          width: 28, height: 28, borderRadius: '8px', display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 13,
          border: '1px solid', transition: 'background-color 200ms var(--ease-out), color 200ms',
          borderColor: selected ? 'text.primary' : 'divider',
          bgcolor: selected ? 'text.primary' : 'background.paper', color: selected ? 'background.paper' : 'text.secondary',
        }}
      >
        {route.id}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', minHeight: 28, pt: 0.4 }}>
          <Typography variant="h3" component="h3">{route.name}</Typography>
          {route.recommended && (
            <Typography variant="caption" sx={{ fontWeight: 600, color: LEVEL_INK.LOW }}>Recommended</Typography>
          )}
          <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1 }}>{route.tags.join(' · ')}</Typography>
          <Typography variant="caption" sx={{ fontWeight: 600, color: worst === 'LOW' ? 'text.secondary' : LEVEL_INK[worst], whiteSpace: 'nowrap' }}>
            {worst === 'LOW' ? 'All Low' : `Up to ${LEVEL_LABEL[worst]}`}
          </Typography>
        </Stack>
        <Typography sx={{ ...nums, fontSize: '0.78rem', color: 'text.secondary', mb: 1 }} noWrap>
          {route.distance_mi.toFixed(0)} mi · {formatDuration(route.elapsed_s)}{hos ? ' incl. rest' : ''} · arr {arrival(route.arrival_local)} {route.arrival_tz}
        </Typography>
        <RiskBar miles={m} />
        {risky.length > 0 && (
          <Stack direction="row" spacing={1.5} sx={{ mt: 0.75 }}>
            {risky.map((k) => (
              <Typography key={k} sx={{ ...nums, fontSize: '0.75rem', color: LEVEL_INK[k], fontWeight: 600 }}>
                {m[k].toFixed(0)} mi {LEVEL_LABEL[k]}
              </Typography>
            ))}
            <Typography sx={{ ...nums, fontSize: '0.75rem', color: 'text.secondary' }}>avg {route.summary.avg_risk.toFixed(2)}/4</Typography>
          </Stack>
        )}
      </Box>
    </ButtonBase>
  )
}
