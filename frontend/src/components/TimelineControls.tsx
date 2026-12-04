import PauseRounded from '@mui/icons-material/PauseRounded'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Slider from '@mui/material/Slider'
import Stack from '@mui/material/Stack'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { HeatMetric, Plan } from '../api/types'
import type { MapController } from '../map/MapController'

interface Props {
  plan: Plan
  controller: MapController | null
  metric: HeatMetric
  onMetric: (m: HeatMetric) => void
  heatVisible: boolean
  onHeatVisible: (v: boolean) => void
}

const HOURS_PER_SECOND = 4
const MARKS = [0, 12, 24, 36, 48].map((v) => ({ value: v, label: `${v}h` }))

/**
 * 0–48 h forecast scrubber. The time value lives here and is pushed straight
 * to the map controller, so scrubbing and playback never re-render the rest of
 * the app.
 */
export function TimelineControls({ plan, controller, metric, onMetric, heatVisible, onHeatVisible }: Props) {
  const max = plan.heatmap.hours
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const tRef = useRef(0)

  const fmt = useMemo(
    () => new Intl.DateTimeFormat('en-US', { timeZone: plan.origin_tz, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    [plan.origin_tz],
  )
  const start = useMemo(() => new Date(plan.heatmap.start_utc).getTime(), [plan.heatmap.start_utc])

  const update = (v: number) => {
    tRef.current = v
    setT(v)
    controller?.setTime(v)
  }

  // Reset to departure whenever a new plan arrives.
  useEffect(() => {
    tRef.current = 0
    setT(0)
    setPlaying(false)
    controller?.setTime(0)
  }, [plan, controller])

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

  return (
    <Paper
      sx={{
        position: 'absolute', left: '50%', bottom: 28, transform: 'translateX(-50%)',
        width: 'min(640px, calc(100% - 32px))', px: 2, pt: 1.25, pb: 0.5,
        border: '1px solid', borderColor: 'divider', boxShadow: '0 8px 24px rgba(15,61,62,0.14)',
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Tooltip title={playing ? 'Pause' : 'Play forecast'}>
          <IconButton size="small" color="primary" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <PauseRounded /> : <PlayArrowRounded />}
          </IconButton>
        </Tooltip>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="overline" color="text.secondary" component="div" sx={{ lineHeight: 1.4 }}>
            Corridor forecast · +{t.toFixed(1)} h from departure
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>{label}</Typography>
        </Box>
        <ToggleButtonGroup size="small" exclusive value={metric} onChange={(_, v) => v && onMetric(v)} aria-label="Heatmap layer">
          <ToggleButton value="risk">Risk</ToggleButton>
          <ToggleButton value="wind">Wind</ToggleButton>
          <ToggleButton value="rain">Rain</ToggleButton>
          <ToggleButton value="snow">Snow</ToggleButton>
        </ToggleButtonGroup>
        <Tooltip title={heatVisible ? 'Hide heatmap' : 'Show heatmap'}>
          <IconButton size="small" onClick={() => onHeatVisible(!heatVisible)} aria-label="Toggle heatmap">
            {heatVisible ? <VisibilityOutlined fontSize="small" /> : <VisibilityOffOutlined fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Stack>
      <Box sx={{ px: 1 }}>
        <Slider
          size="small"
          min={0}
          max={max}
          step={0.1}
          marks={MARKS}
          value={t}
          onChange={(_, v) => {
            setPlaying(false)
            update(v as number)
          }}
          valueLabelDisplay="off"
          aria-label="Hours from departure"
          sx={{ '& .MuiSlider-markLabel': { fontSize: 11, color: 'text.secondary' }, '& .MuiSlider-thumb': { transition: 'none' }, '& .MuiSlider-track': { transition: 'none' } }}
        />
      </Box>
    </Paper>
  )
}
