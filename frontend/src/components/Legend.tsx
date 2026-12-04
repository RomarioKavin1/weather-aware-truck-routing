import Box from '@mui/material/Box'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { HeatMetric } from '../api/types'
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL, METRIC_RAMP } from '../lib/risk'

export function Legend({ metric, heatVisible }: { metric: HeatMetric; heatVisible: boolean }) {
  const ramp = METRIC_RAMP[metric]
  return (
    <Paper sx={{ position: 'absolute', top: 12, left: 12, p: { xs: 0.75, md: 1.25 }, border: '1px solid', borderColor: 'divider', minWidth: { md: 170 }, maxWidth: { xs: 'calc(100% - 70px)', md: 'none' } }}>
      <Typography variant="overline" color="text.secondary" component="div" sx={{ lineHeight: 1.6, display: { xs: 'none', md: 'block' } }}>Route risk</Typography>
      <Stack direction={{ xs: 'row', md: 'column' }} spacing={{ xs: 1, md: 0.4 }} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {LEVELS.map((l) => (
          <Stack key={l} direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 18, height: 5, borderRadius: 2, bgcolor: LEVEL_COLOR[l] }} />
            <Typography variant="caption">{LEVEL_LABEL[l]}</Typography>
          </Stack>
        ))}
      </Stack>
      {heatVisible && metric !== 'risk' && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="overline" color="text.secondary" component="div" sx={{ lineHeight: 1.6 }}>
            {ramp.label} ({ramp.unit})
          </Typography>
          <Box sx={{ height: 8, borderRadius: 1, background: `linear-gradient(90deg, ${ramp.stops.map(([, c]) => c).join(',')})` }} />
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="caption" color="text.secondary">{ramp.stops[0][0]}</Typography>
            <Typography variant="caption" color="text.secondary">{ramp.stops[ramp.stops.length - 1][0]}+</Typography>
          </Stack>
        </Box>
      )}
    </Paper>
  )
}
