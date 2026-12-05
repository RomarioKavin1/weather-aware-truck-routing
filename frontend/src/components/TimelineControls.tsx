import PauseRounded from '@mui/icons-material/PauseRounded'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Slider from '@mui/material/Slider'
import Stack from '@mui/material/Stack'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { HeatMetric, Plan, Route } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL } from '../lib/risk'
import { positionAt, riskRibbon } from '../lib/track'
import type { MapController } from '../map/MapController'
import { mono } from '../theme'

interface Props {
  plan: Plan
  route: Route | null
  controller: MapController | null
  metric: HeatMetric
  onMetric: (m: HeatMetric) => void
  heatVisible: boolean
  onHeatVisible: (v: boolean) => void
  /** Hours from departure to start at (e.g. from a shared link). */
  initialTime: number
  /** Called when the user settles on a time: slider released or playback paused. Never per frame. */
  onTimeCommit: (t: number) => void
}

const HOURS_PER_SECOND = 4
const MARKS = [0, 12, 24, 36, 48].map((v) => ({ value: v, label: `${v}h` }))
// After arrival the rail is hatched: there is no truck on the road to be at risk.
const HATCH = 'repeating-linear-gradient(135deg, var(--mui-palette-divider) 0 3px, transparent 3px 6px)'

interface Rail {
  background: string
  onset: { at: number; label: string } | null // first hour the truck meets High or worse
  arrival: number | null // fraction of the timeline, if the truck arrives within it
}

/** The selected route's risk in time: hard-stop gradient for the rail plus its two landmarks. */
function buildRail(route: Route | null, hours: number): Rail {
  if (!route) return { background: HATCH, onset: null, arrival: null }
  const ribbon = riskRibbon(route, hours)
  const stops = ribbon.flatMap((s) => {
    const c = s.level ? LEVEL_COLOR[s.level] : 'transparent'
    return [`${c} ${(s.from * 100).toFixed(2)}%`, `${c} ${(s.to * 100).toFixed(2)}%`]
  })
  const first = ribbon.find((s) => s.level === 'HIGH' || s.level === 'SEVERE' || s.level === 'NO_TRAVEL')
  const arrival = route.elapsed_s / 3600 / hours
  return {
    background: `linear-gradient(90deg, ${stops.join(', ')}), ${HATCH}`,
    onset: first ? { at: first.from, label: `${LEVEL_LABEL[first.level!]} from +${(first.from * hours).toFixed(1)}h` } : null,
    arrival: arrival <= 1 ? arrival : null,
  }
}

function Landmark({ at, label, align }: { at: number; label?: string; align: 'left' | 'right' }) {
  return (
    <Box sx={{ position: 'absolute', top: 0, left: `${at * 100}%`, pointerEvents: 'none' }}>
      {/* Tick from under the label down through the rail (rail sits 24–34 px from the top). */}
      <Box sx={{ position: 'absolute', left: 0, top: 12, height: 22, width: '1px', bgcolor: 'text.primary', opacity: 0.55 }} />
      {label && <Typography
        sx={{
          fontVariantNumeric: 'tabular-nums', position: 'absolute', top: 0, fontSize: 10.5, lineHeight: 1, color: 'text.secondary', whiteSpace: 'nowrap',
          ...(align === 'left' ? { left: 3 } : { right: 3 }),
        }}
      >
        {label}
      </Typography>}
    </Box>
  )
}

/**
 * 0–48 h forecast scrubber. Its rail is the selected route's risk ribbon in
 * time, so the moment the truck meets risk is visible before you scrub to it.
 * The time value lives here and is pushed straight to the map controller, so
 * scrubbing and playback never re-render the rest of the app. The parent
 * remounts this component (via `key`) for each new plan, which resets it to
 * `initialTime` (the map controller gets the same time with the plan).
 */
export function TimelineControls({
  plan, route, controller, metric, onMetric, heatVisible, onHeatVisible, initialTime, onTimeCommit,
}: Props) {
  const max = plan.heatmap.hours
  const [t, setT] = useState(initialTime)
  const [playing, setPlaying] = useState(false)
  const tRef = useRef(initialTime)

  const fmt = useMemo(
    () => new Intl.DateTimeFormat('en-US', { timeZone: plan.origin_tz, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    [plan.origin_tz],
  )
  const start = useMemo(() => new Date(plan.heatmap.start_utc).getTime(), [plan.heatmap.start_utc])
  const rail = useMemo(() => buildRail(route, max), [route, max])
  const landmarks = useMemo(() => {
    // Ticks for risk onset and arrival. Labels read away from the rail's ends,
    // and merge onto one tick when the two moments are too close to label apart.
    const arr = route ? `arr ${route.arrival_local.split(' ').slice(-1)[0]}` : ''
    const align = (at: number): 'left' | 'right' => (at > 0.7 ? 'right' : 'left')
    const { onset, arrival } = rail
    if (onset && arrival !== null && arrival - onset.at < 0.3) {
      return [{ at: onset.at, label: `${onset.label} · ${arr}`, align: align(onset.at) }, { at: arrival, align: align(arrival) }]
    }
    return [
      ...(onset ? [{ at: onset.at, label: onset.label, align: align(onset.at) }] : []),
      ...(arrival !== null ? [{ at: arrival, label: arr, align: align(arrival) }] : []),
    ]
  }, [rail, route])

  const update = (v: number) => {
    tRef.current = v
    setT(v)
    controller?.setTime(v)
  }

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      let next = tRef.current + dt * HOURS_PER_SECOND
      if (next > max) next = 0
      update(next)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, max, controller])

  const label = fmt.format(new Date(start + t * 3600_000))
  const pos = route ? positionAt(route, t * 3600) : null
  const truckStatus = !route || !pos ? null
    : pos.arrived ? `${route.name} has arrived`
      : `${route.name} · mile ${pos.mile.toFixed(0)} of ${route.distance_mi.toFixed(0)}`

  return (
    <Box
      sx={{
        pointerEvents: 'auto', width: '100%', maxWidth: 680, px: 2, pt: 1.25, pb: 0.25,
        bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '14px',
        boxShadow: 'var(--sheet-shadow)',
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.25, rowGap: 1 }}>
        <Tooltip title={playing ? 'Pause' : 'Play the next 48 hours'}>
          <IconButton
            size="small"
            onClick={() => {
              if (playing) onTimeCommit(tRef.current)
              setPlaying(!playing)
            }}
            aria-label={playing ? 'Pause' : 'Play'}
            sx={{
              width: 34, height: 34, borderRadius: '50%', bgcolor: 'text.primary', color: 'background.paper',
              '&:hover': { bgcolor: 'text.primary', opacity: 0.88 },
            }}
          >
            {playing ? <PauseRounded fontSize="small" /> : <PlayArrowRounded fontSize="small" />}
          </IconButton>
        </Tooltip>
        <Box sx={{ minWidth: 170, flex: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
            <Typography sx={{ ...mono, fontSize: '0.86rem', fontWeight: 600 }}>{label}</Typography>
            <Typography sx={{ ...mono, fontSize: '0.75rem', color: 'text.secondary' }}>+{t.toFixed(1)} h</Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" component="div" noWrap sx={{ display: { xs: 'none', sm: 'block' } }}>
            {truckStatus ?? 'Forecast along the corridor'}
          </Typography>
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <ToggleButtonGroup size="small" exclusive value={metric} onChange={(_, v) => v && onMetric(v)} aria-label="Heatmap layer">
            <ToggleButton value="risk">Risk</ToggleButton>
            <ToggleButton value="wind">Wind</ToggleButton>
            <ToggleButton value="rain">Rain</ToggleButton>
            <ToggleButton value="snow">Snow</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title={heatVisible ? 'Hide heatmap' : 'Show heatmap'}>
            <IconButton size="small" onClick={() => onHeatVisible(!heatVisible)} aria-label="Toggle heatmap" sx={{ color: 'text.secondary' }}>
              {heatVisible ? <VisibilityOutlined fontSize="small" /> : <VisibilityOffOutlined fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>
      <Box sx={{ position: 'relative', mx: 0.75, pt: 1.75 }}>
        {landmarks.map((m) => <Landmark key={m.at} {...m} />)}
        <Slider
          min={0}
          max={max}
          step={0.1}
          marks={MARKS}
          value={t}
          track={false}
          onChange={(_, v) => {
            setPlaying(false)
            update(v as number)
          }}
          onChangeCommitted={(_, v) => onTimeCommit(v as number)}
          valueLabelDisplay="off"
          aria-label="Hours from departure"
          aria-valuetext={`${label}, ${t.toFixed(1)} hours from departure`}
          sx={{
            color: 'text.primary', height: 10, py: 1.25,
            '& .MuiSlider-rail': { background: rail.background, opacity: 1, height: 10, borderRadius: '4px' },
            '& .MuiSlider-thumb': {
              width: 18, height: 18, bgcolor: 'background.paper', border: '2px solid', borderColor: 'text.primary',
              transition: 'box-shadow 160ms', boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
              '&:hover, &.Mui-focusVisible': { boxShadow: '0 0 0 5px var(--mui-palette-action-selected)' },
              '&.Mui-active': { boxShadow: '0 0 0 7px var(--mui-palette-action-selected)' },
            },
            '& .MuiSlider-mark': { bgcolor: 'background.paper', height: 10, width: 1.5, opacity: 0.9 },
            '& .MuiSlider-markLabel': { ...mono, fontSize: 10.5, color: 'text.secondary', top: 26 },
          }}
        />
      </Box>
    </Box>
  )
}
