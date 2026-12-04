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
import type { Place, PlanRequest } from '../api/types'
import { PlaceAutocomplete } from './PlaceAutocomplete'

interface Props {
  loading: boolean
  fieldErrors: Record<string, string>
  onSubmit: (req: PlanRequest) => void
}

/** Tomorrow at `hour`:00 on the wall clock of `timeZone`, as "YYYY-MM-DDTHH:00". */
function tomorrowAt(hour: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(Date.now() + 24 * 3600_000))
  return `${parts}T${String(hour).padStart(2, '0')}:00`
}

// Demo trip. Chosen because the forecast shows heavy rain on one of its routes;
// change it to any corridor with interesting weather on the day you demo.
const EXAMPLE = {
  origin: { label: 'Dallas, Texas, US', lat: 32.7767, lon: -96.797 } as Place,
  destination: { label: 'Memphis, Tennessee, US', lat: 35.1495, lon: -90.049 } as Place,
  weight: '42000',
  departure: () => tomorrowAt(11, 'America/Chicago'),
}

export function PlanForm({ loading, fieldErrors, onSubmit }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [departure, setDeparture] = useState('') // empty = leave now
  const [weight, setWeight] = useState('42000')
  const [interval, setInterval] = useState<10 | 25 | 50>(25)
  const [hos, setHos] = useState(false)
  const [touched, setTouched] = useState(false)

  const weightNum = Number(weight)
  const localErrors: Record<string, string> = {}
  if (!origin) localErrors.origin = 'Choose an origin'
  if (!destination) localErrors.destination = 'Choose a destination'
  if (!weight || !Number.isFinite(weightNum) || weightNum < 1000 || weightNum > 120000)
    localErrors.weight_lb = 'Enter 1,000 – 120,000 lb'
  const err = (k: string) => (touched ? localErrors[k] : undefined) ?? fieldErrors[k] ?? fieldErrors[`${k}.lat`]

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    setTouched(true)
    if (Object.keys(localErrors).length) return
    onSubmit({ origin: origin!, destination: destination!, departure_local: departure || null, weight_lb: weightNum, interval_mi: interval, hos })
  }

  const loadExample = () => {
    setOrigin(EXAMPLE.origin)
    setDestination(EXAMPLE.destination)
    setWeight(EXAMPLE.weight)
    const dep = EXAMPLE.departure()
    setDeparture(dep)
    onSubmit({
      origin: EXAMPLE.origin, destination: EXAMPLE.destination, departure_local: dep,
      weight_lb: Number(EXAMPLE.weight), interval_mi: interval, hos,
    })
  }

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <Stack spacing={1.75}>
        <PlaceAutocomplete label="Origin" value={origin} onChange={setOrigin} error={err('origin')} />
        <PlaceAutocomplete label="Destination" value={destination} onChange={setDestination} error={err('destination')} />
        <Stack direction="row" spacing={1.5}>
          <TextField
            label="Departure"
            type="datetime-local"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            error={!!err('departure_local')}
            helperText={err('departure_local') ?? 'Origin local time · empty = now'}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 900 } }}
            sx={{ flex: 1.4 }}
          />
          <TextField
            label="Load weight"
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^\d]/g, ''))}
            error={!!err('weight_lb')}
            helperText={err('weight_lb') ?? 'Cargo + truck'}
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
              Weather checkpoint every
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={interval}
              onChange={(_, v) => v && setInterval(v)}
              aria-label="Checkpoint interval"
            >
              {[10, 25, 50].map((v) => (
                <ToggleButton key={v} value={v} sx={{ px: 1.5 }}>{v} mi</ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
          <Tooltip title="Adds FMCSA hours-of-service stops (30-min break after 8 h driving, 10-h rest after 11 h), so later checkpoints use the weather at the time the truck really gets there.">
            <FormControlLabel
              control={<Switch size="small" checked={hos} onChange={(e) => setHos(e.target.checked)} />}
              label={<Typography variant="body2">Rest breaks</Typography>}
              sx={{ mr: 0 }}
            />
          </Tooltip>
        </Stack>

        <Stack direction="row" spacing={1}>
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading}>
            {loading ? 'Planning…' : 'Plan routes'}
          </Button>
          <Button variant="outlined" onClick={loadExample} disabled={loading} sx={{ flexShrink: 0 }}>
            Try example
          </Button>
        </Stack>
      </Stack>
    </Box>
  )
}
