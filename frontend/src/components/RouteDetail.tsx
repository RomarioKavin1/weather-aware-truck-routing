import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import type { Route } from '../api/types'
import { LEVEL_COLOR, LEVEL_INK, LEVEL_LABEL } from '../lib/risk'
import { mono } from '../theme'

interface Props {
  route: Route
  onFocusCheckpoint: (index: number) => void
}

/** Risk strip along the selected route plus its checkpoint list (ETA, level, why). */
export function RouteDetail({ route, onFocusCheckpoint }: Props) {
  const [showAll, setShowAll] = useState(false)
  const total = route.distance_mi || 1
  const rows = route.checkpoints.map((cp, index) => ({ cp, index }))
  const notable = rows.filter(({ cp }) => cp.level !== 'LOW')
  const shown = showAll ? rows : notable

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {notable.length ? `${notable.length} of ${rows.length} checkpoints above Low` : `All ${rows.length} checkpoints Low`}
        </Typography>
      </Stack>

      {/* Segment strip, positioned by mile */}
      <Box sx={{ display: 'flex', gap: '1px', height: 10, borderRadius: '3px', overflow: 'hidden' }}>
        {route.segments.map((s) => (
          <Tooltip key={s.from_mile} title={`Mile ${s.from_mile.toFixed(0)}–${s.to_mile.toFixed(0)}: ${LEVEL_LABEL[s.level]}`}>
            <Box sx={{ width: `${((s.to_mile - s.from_mile) / total) * 100}%`, bgcolor: LEVEL_COLOR[s.level] }} />
          </Tooltip>
        ))}
      </Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.5 }}>
        <Typography sx={{ ...mono, fontSize: 10.5, color: 'text.secondary' }}>mi 0</Typography>
        <Typography sx={{ ...mono, fontSize: 10.5, color: 'text.secondary' }}>mi {route.distance_mi.toFixed(0)}</Typography>
      </Stack>

      <Stack sx={{ mt: 1, mx: -1.25 }}>
        {shown.map(({ cp, index }) => (
          <ButtonBase
            key={index}
            onClick={() => onFocusCheckpoint(index)}
            sx={{
              display: 'grid', gridTemplateColumns: '10px 54px 1fr auto', columnGap: 1, alignItems: 'center',
              textAlign: 'left', px: 1.25, py: 0.75, borderRadius: '8px',
              transition: 'background-color 160ms', '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: LEVEL_COLOR[cp.level] }} />
            <Typography sx={{ ...mono, fontSize: '0.74rem', color: 'text.secondary' }}>mi {cp.mile.toFixed(0)}</Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ ...mono, fontSize: '0.78rem', fontWeight: 600 }}>
                {cp.eta_local} <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>{cp.eta_tz}</Box>
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap component="div">{cp.reasons[0]}</Typography>
            </Box>
            <Typography variant="caption" sx={{ fontWeight: 600, color: LEVEL_INK[cp.level], whiteSpace: 'nowrap' }}>
              {LEVEL_LABEL[cp.level]}
            </Typography>
          </ButtonBase>
        ))}
        {shown.length === 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ px: 1.25, py: 0.5 }}>
            No checkpoint reaches Moderate or worse at the time the truck passes it.
          </Typography>
        )}
      </Stack>
      <Button size="small" onClick={() => setShowAll((v) => !v)} sx={{ mt: 0.5, ml: -1, color: 'text.secondary' }}>
        {showAll ? 'Show notable checkpoints only' : `Show all ${rows.length} checkpoints`}
      </Button>
    </Box>
  )
}
