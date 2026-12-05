import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { HeatMetric } from '../api/types'
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL, METRIC_RAMP } from '../lib/risk'
import { mono } from '../theme'

/** Compact key: the five risk levels, plus the active weather layer's scale. */
export function Legend({ metric, heatVisible }: { metric: HeatMetric; heatVisible: boolean }) {
  const ramp = METRIC_RAMP[metric]
  const showRamp = heatVisible && metric !== 'risk'
  return (
    <Box
      sx={{
        px: 1.25, py: 0.75, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider',
        borderRadius: '10px', boxShadow: 'var(--sheet-shadow)', pointerEvents: 'auto',
      }}
    >
      <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        {LEVELS.map((l) => (
          <Stack key={l} direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
            <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: LEVEL_COLOR[l] }} />
            <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }}>{LEVEL_LABEL[l]}</Typography>
          </Stack>
        ))}
      </Stack>
      {showRamp && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.75 }} className="rise">
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{ramp.label}</Typography>
          <Typography sx={{ ...mono, fontSize: 10.5, color: 'text.secondary' }}>{ramp.stops[0][0]}</Typography>
          <Box sx={{ flex: 1, minWidth: 80, height: 6, borderRadius: 3, background: `linear-gradient(90deg, ${ramp.stops.map(([, c]) => c).join(',')})` }} />
          <Typography sx={{ ...mono, fontSize: 10.5, color: 'text.secondary', whiteSpace: 'nowrap' }}>
            {ramp.stops[ramp.stops.length - 1][0]}+ {ramp.unit}
          </Typography>
        </Stack>
      )}
    </Box>
  )
}
