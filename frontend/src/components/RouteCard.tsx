import StarRounded from '@mui/icons-material/StarRounded'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { LevelName, Route } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL, formatDuration } from '../lib/risk'
import { RiskBar } from './RiskBar'

interface Props {
  route: Route
  selected: boolean
  hos: boolean
  onSelect: () => void
}

const STAT_LEVELS: LevelName[] = ['NO_TRAVEL', 'SEVERE', 'HIGH']

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ lineHeight: 1.2 }}>{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    </Box>
  )
}

export function RouteCard({ route, selected, hos, onSelect }: Props) {
  const s = route.summary
  const notRecommendedNoTravel = s.miles_by_level.NO_TRAVEL > 0
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={selected}
      sx={{
        display: 'block', width: '100%', textAlign: 'left', borderRadius: 2, p: 1.75,
        border: '1.5px solid', borderColor: selected ? 'primary.main' : 'divider',
        bgcolor: selected ? 'rgba(15,61,62,0.04)' : 'background.paper',
        transition: 'border-color 120ms, background-color 120ms',
        '&:hover': { borderColor: selected ? 'primary.main' : '#b9c4c2' },
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.25 }}>
        <Typography variant="h2" component="h3">{route.name}</Typography>
        {route.recommended && (
          <Chip icon={<StarRounded />} label="Recommended" size="small" color="primary" sx={{ height: 22, fontWeight: 600 }} />
        )}
        {route.tags.map((t) => (
          <Chip key={t} label={t} size="small" variant="outlined" sx={{ height: 22 }} />
        ))}
        <Box  sx={{ flex: 1 }}/>
        <Typography variant="caption" color="text.secondary">#{route.rank}</Typography>
      </Stack>

      <Stack direction="row" spacing={2.5} sx={{ mb: 1.25 }}>
        <Stat label="Distance" value={`${route.distance_mi.toFixed(0)} mi`} />
        <Stat label={hos ? 'Trip time' : 'Drive time'} value={formatDuration(route.elapsed_s)} />
        <Stat label="Arrives" value={`${route.arrival_local} ${route.arrival_tz}`} />
      </Stack>

      <RiskBar miles={s.miles_by_level} />

      <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", mt: 1 }} useFlexGap>
        {STAT_LEVELS.map((k) => (
          <Stack key={k} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: LEVEL_COLOR[k] }} />
            <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {LEVEL_LABEL[k]} <b>{s.miles_by_level[k].toFixed(0)} mi</b>
            </Typography>
          </Stack>
        ))}
        <Typography variant="caption" color="text.secondary">
          Avg risk <b>{s.avg_risk.toFixed(2)}</b>/4
        </Typography>
      </Stack>
      {notRecommendedNoTravel && (
        <Typography variant="caption" color="#6A1B9A" component="div" sx={{ fontWeight: 600, mt: 0.75 }}>
          Passes through No Travel conditions
        </Typography>
      )}
    </ButtonBase>
  )
}
