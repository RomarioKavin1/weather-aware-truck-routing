import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import InputAdornment from '@mui/material/InputAdornment'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import type { Place } from '../api/types'
import { formErrors, type Interval, type TripForm } from '../lib/tripForm'
import { PlaceAutocomplete } from './PlaceAutocomplete'

interface Props {
  value: TripForm
  onChange: (form: TripForm) => void
  loading: boolean
  fieldErrors: Record<string, string>
  /** Called with a form that passed local validation. */
  onSubmit: (form: TripForm) => void
  onExample: () => void
}

/** Controlled trip form: App owns the values, so links and "Plan for HH:00" can fill it. */
export function PlanForm({ value, onChange, loading, fieldErrors, onSubmit, onExample }: Props) {
  const { origin, destination, departure, weight, interval, hos } = value
  const [touched, setTouched] = useState(false)
  const set = <K extends keyof TripForm>(k: K, v: TripForm[K]) => onChange({ ...value, [k]: v })

  const localErrors = formErrors(value)
  const err = (k: string) => (touched ? localErrors[k] : undefined) ?? fieldErrors[k] ?? fieldErrors[`${k}.lat`]

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    setTouched(true)
    if (Object.keys(localErrors).length) return
    onSubmit(value)
  }

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Stack spacing={1.5}>
        <PlaceAutocomplete label="Origin" value={origin} onChange={(p: Place | null) => set('origin', p)} error={err('origin')} />
        <PlaceAutocomplete label="Destination" value={destination} onChange={(p: Place | null) => set('destination', p)} error={err('destination')} />
        <Stack direction="row" spacing={1.5}>
          <TextField
            label="Leave at (origin time)"
            type="datetime-local"
            value={departure}
            onChange={(e) => set('departure', e.target.value)}
            error={!!err('departure_local')}
            helperText={err('departure_local') ?? (departure ? undefined : 'Empty = leave now')}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 900 } }}
            sx={{ flex: 1.4 }}
          />
          <TextField
            label="Gross weight"
            value={weight}
            onChange={(e) => set('weight', e.target.value.replace(/[^\d]/g, ''))}
            error={!!err('weight_lb')}
            helperText={err('weight_lb')}
            slotProps={{
              htmlInput: { inputMode: 'numeric' },
              input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
            }}
            sx={{ flex: 1 }}
          />
        </Stack>

        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Box>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
              Checkpoint every
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={interval}
              onChange={(_, v: Interval | null) => v && set('interval', v)}
              aria-label="Checkpoint interval"
            >
              {[10, 25, 50].map((v) => (
                <ToggleButton key={v} value={v} sx={{ px: 1.25 }}>{v} mi</ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
          <Tooltip title="Adds FMCSA hours-of-service stops (30-min break after 8 h driving, 10-h rest after 11 h), so later checkpoints use the weather at the time the truck really gets there.">
            <FormControlLabel
              control={<Switch size="small" checked={hos} onChange={(e) => set('hos', e.target.checked)} />}
              label={<Typography variant="body2" color="text.secondary">Rest breaks</Typography>}
              sx={{ mr: 0, mt: 2, gap: 0.5 }}
            />
          </Tooltip>
        </Stack>

        <Stack direction="row" spacing={1}>
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading}>
            {loading ? 'Planning…' : 'Plan routes'}
          </Button>
          <Button variant="outlined" size="large" onClick={onExample} disabled={loading} sx={{ flexShrink: 0 }}>
            Try example
          </Button>
        </Stack>
      </Stack>
    </Box>
  )
}
