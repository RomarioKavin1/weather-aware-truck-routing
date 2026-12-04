import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import type { Route } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL } from '../lib/risk'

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
      <Typography variant="overline" color="text.secondary">{route.name} · along the route</Typography>

      {/* Segment strip, positioned by mile */}
      <Box sx={{ position: 'relative', height: 14, borderRadius: 1, overflow: 'hidden', display: 'flex', mt: 0.5 }}>
        {route.segments.map((s) => (
          <Tooltip key={s.from_mile} title={`Mile ${s.from_mile.toFixed(0)}–${s.to_mile.toFixed(0)}: ${LEVEL_LABEL[s.level]}`}>
            <Box sx={{ width: `${((s.to_mile - s.from_mile) / total) * 100}%`, bgcolor: LEVEL_COLOR[s.level] }} />
          </Tooltip>
        ))}
      </Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.25 }}>
        <Typography variant="caption" color="text.secondary">
          {route.checkpoints[0]?.eta_local} {route.checkpoints[0]?.eta_tz}
        </Typography>
        <Typography variant="caption" color="text.secondary">{route.distance_mi.toFixed(0)} mi</Typography>
      </Stack>

      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mt: 1.5, mb: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {notable.length
            ? `${notable.length} of ${rows.length} checkpoints above Low`
            : `All ${rows.length} checkpoints are Low risk`}
        </Typography>
        <Button size="small" onClick={() => setShowAll((v) => !v)} sx={{ minWidth: 0, px: 1 }}>
          {showAll ? 'Notable only' : 'Show all'}
        </Button>
      </Stack>

      <Stack sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden', maxHeight: 320, overflowY: 'auto' }}>
        {shown.map(({ cp, index }) => (
          <ButtonBase
            key={index}
            onClick={() => onFocusCheckpoint(index)}
            sx={{
              display: 'grid', gridTemplateColumns: '52px 1fr auto', columnGap: 1, alignItems: 'center',
              textAlign: 'left', px: 1.25, py: 0.9, borderBottom: '1px solid', borderColor: 'divider',
              '&:last-of-type': { borderBottom: 0 }, '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>
              mi {cp.mile.toFixed(0)}
            </Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {cp.eta_local} <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>{cp.eta_tz}</Box>
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap component="div">{cp.reasons[0]}</Typography>
            </Box>
            <Box
              component="span"
              sx={{
                fontSize: 11, fontWeight: 700, color: '#fff', borderRadius: 1, px: 0.75, py: 0.25,
                bgcolor: LEVEL_COLOR[cp.level], whiteSpace: 'nowrap',
              }}
            >
              {LEVEL_LABEL[cp.level]}
            </Box>
          </ButtonBase>
        ))}
        {shown.length === 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ p: 1.25 }}>
            No checkpoint reaches Moderate or worse at the time the truck passes it.
          </Typography>
        )}
      </Stack>
    </Box>
  )
}
