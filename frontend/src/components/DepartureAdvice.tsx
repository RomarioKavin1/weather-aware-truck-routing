import ScheduleRounded from '@mui/icons-material/ScheduleRounded'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useMemo } from 'react'
import type { DepartureAdvice as Advice } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL } from '../lib/risk'

interface Props {
  advice: Advice
  departureUtc: string
  originTz: string
  disabled: boolean
  /** Re-plan leaving at this origin-local time ("YYYY-MM-DDTHH:mm"). */
  onPlanAt: (departureLocalIso: string) => void
}

/**
 * The next 24 h of departure times, each coloured by the worst level on the
 * best route if the truck left then, plus a one-click re-plan for the
 * suggested hour.
 */
export function DepartureAdvice({ advice, departureUtc, originTz, disabled, onPlanAt }: Props) {
  const { suggested, by_hour } = advice
  const fmt = useMemo(
    () => new Intl.DateTimeFormat('en-US', { timeZone: originTz, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    [originTz],
  )
  const start = new Date(departureUtc).getTime()
  const last = by_hour[by_hour.length - 1]?.delay_h ?? 0
  const suggestedTime = suggested?.departure_local_iso.slice(11, 16)

  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="overline" color="text.secondary">
        {suggested ? 'Better departure time' : 'Departure time'}
      </Typography>
      <Paper sx={{ mt: 0.5, p: 1.5, border: '1px solid', borderColor: 'divider' }}>
        <Box
          role="img"
          aria-label={`Risk by departure hour over the next ${last} hours`}
          sx={{ display: 'flex', gap: '2px', alignItems: 'flex-end' }}
        >
          {by_hour.map((h) => {
            const isNow = h.delay_h === 0
            const isSuggested = h.delay_h === suggested?.delay_h
            return (
              <Tooltip
                key={h.delay_h}
                title={`${isNow ? 'As planned' : `+${h.delay_h} h`} · ${fmt.format(new Date(start + h.delay_h * 3600_000))} · ` +
                  `Route ${h.route_id}: ${LEVEL_LABEL[h.worst_level]}`}
              >
                <Box
                  sx={{
                    flex: 1, minWidth: 0, height: isNow || isSuggested ? 22 : 16, borderRadius: '3px',
                    bgcolor: LEVEL_COLOR[h.worst_level],
                    outline: isNow || isSuggested ? '2px solid' : 'none', outlineOffset: '1px',
                    outlineColor: isSuggested ? 'primary.main' : 'text.secondary',
                  }}
                />
              </Tooltip>
            )
          })}
        </Box>
        <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.75 }}>
          {['As planned', `+${Math.round(last / 2)} h`, `+${last} h`].map((l) => (
            <Typography key={l} variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>{l}</Typography>
          ))}
        </Stack>

        {suggested ? (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 1.25 }}>
            <Typography variant="body2" sx={{ flex: 1 }}>{suggested.reason}</Typography>
            <Button
              variant="contained"
              size="small"
              startIcon={<ScheduleRounded />}
              disabled={disabled}
              onClick={() => onPlanAt(suggested.departure_local_iso)}
              sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
            >
              Plan for {suggestedTime}
            </Button>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
            Leaving later in the next 24 h doesn't make this trip safer.
          </Typography>
        )}
      </Paper>
    </Box>
  )
}
