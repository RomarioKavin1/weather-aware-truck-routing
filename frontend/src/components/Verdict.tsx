import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { LevelName, Plan } from '../api/types'
import { LEVEL_COLOR, LEVEL_INK } from '../lib/risk'

const STATUS: Partial<Record<LevelName, string>> = {
  LOW: 'Clear run',
  MODERATE: 'Mostly clear',
  HIGH: 'Least risky option',
  SEVERE: 'Least risky option',
  UNKNOWN: 'Partly beyond the forecast',
}

/** The recommendation in one sentence, then the reasons it beat each other route. */
export function Verdict({ plan }: { plan: Plan }) {
  const best = plan.routes.find((r) => r.recommended)!
  const worst = plan.all_no_travel ? 'NO_TRAVEL' : best.summary.max_level
  const m = best.summary.miles_by_level
  const expect = m.SEVERE > 0 ? `${m.SEVERE.toFixed(0)} Severe miles` : m.HIGH > 0 ? `${m.HIGH.toFixed(0)} High miles` : null
  return (
    <Box>
      <Typography variant="h2" component="p">
        {plan.all_no_travel ? 'No safe route at this departure' : `Take ${best.name}`}
      </Typography>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mt: 0.5 }}>
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: LEVEL_COLOR[worst], flexShrink: 0 }} />
        <Typography variant="body2" sx={{ fontWeight: 550, color: worst === 'LOW' ? 'text.secondary' : LEVEL_INK[worst] }}>
          {plan.all_no_travel ? 'Every route meets No Travel conditions' : STATUS[worst]}
          {expect && !plan.all_no_travel ? `, expect ${expect}` : ''}
        </Typography>
      </Stack>
      <Stack component="ul" spacing={0.5} sx={{ m: 0, mt: 1, pl: 2, color: 'text.secondary' }}>
        {plan.explanation.map((line) => (
          <Typography key={line} component="li" variant="body2">{line}</Typography>
        ))}
      </Stack>
    </Box>
  )
}
