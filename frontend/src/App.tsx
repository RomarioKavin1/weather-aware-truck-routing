import InfoOutlined from '@mui/icons-material/InfoOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Divider from '@mui/material/Divider'
import LinearProgress from '@mui/material/LinearProgress'
import Paper from '@mui/material/Paper'
import Skeleton from '@mui/material/Skeleton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, fetchPlan } from './api/client'
import type { HeatMetric, Plan, PlanRequest } from './api/types'
import { Legend } from './components/Legend'
import { MapView } from './components/MapView'
import { PlanForm } from './components/PlanForm'
import { RouteCard } from './components/RouteCard'
import { TimelineControls } from './components/TimelineControls'
import type { MapController } from './map/MapController'

const PANEL_WIDTH = 420

export default function App() {
  const [controller, setController] = useState<MapController | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [metric, setMetric] = useState<HeatMetric>('risk')
  const [heatVisible, setHeatVisible] = useState(true)
  const abortRef = useRef<AbortController | null>(null)

  const submit = useCallback(async (req: PlanRequest) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError(null)
    setFieldErrors({})
    try {
      const p = await fetchPlan(req, ctrl.signal)
      setPlan(p)
      setSelected(p.recommended_route_id)
    } catch (e) {
      if (ctrl.signal.aborted) return
      if (e instanceof ApiError) {
        setError(e.message)
        setFieldErrors(e.fieldErrors)
      } else setError('Could not reach the server. Check your connection and retry.')
    } finally {
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => { controller?.setPlan(plan) }, [controller, plan])
  useEffect(() => { if (selected) controller?.setSelected(selected) }, [controller, selected])
  useEffect(() => { controller?.setMetric(metric) }, [controller, metric])
  useEffect(() => { controller?.setHeatVisible(heatVisible) }, [controller, heatVisible])

  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', md: 'row' }, height: { md: '100vh' }, bgcolor: 'background.default' }}>
      <Box
        component="aside"
        sx={{
          width: { md: PANEL_WIDTH }, flexShrink: 0, overflowY: { md: 'auto' }, bgcolor: 'background.paper',
          borderRight: { md: '1px solid' }, borderColor: { md: 'divider' },
        }}
      >
        <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: 0.5 }}>
            <Box component="img" src="/favicon.svg" alt="" sx={{ width: 28, height: 28 }} />
            <Typography variant="h1">Weather-Aware Truck Routing</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
            Compare three truck routes by forecast weather at the time you reach each checkpoint.
          </Typography>
          <PlanForm loading={loading} fieldErrors={fieldErrors} onSubmit={submit} />
        </Box>

        <Divider />

        <Box sx={{ px: 2.5, py: 2 }} aria-live="polite">
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {loading && !plan && (
            <Stack spacing={1.5}>
              {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={128} />)}
            </Stack>
          )}

          {!plan && !loading && !error && (
            <Typography variant="body2" color="text.secondary">
              Enter a trip, or press <b>Try example</b> for Dallas → Memphis with a 42,000 lb load, leaving tomorrow at 11:00.
            </Typography>
          )}

          {plan && (
            <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
              <Typography variant="overline" color="text.secondary">Why this route</Typography>
              <Alert
                severity={plan.all_no_travel ? 'error' : 'success'}
                icon={false}
                sx={{ mb: 2, mt: 0.5, '& .MuiAlert-message': { width: '100%' } }}
              >
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  {plan.all_no_travel
                    ? 'No safe route at this departure time'
                    : `Take Route ${plan.recommended_route_id}`}
                </Typography>
                <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2 }}>
                  {plan.explanation.map((line) => (
                    <Typography key={line} component="li" variant="body2">{line}</Typography>
                  ))}
                </Stack>
              </Alert>

              <Typography variant="overline" color="text.secondary">
                Routes · departing {plan.departure_local} {plan.departure_tz}
              </Typography>
              <Stack spacing={1.25} sx={{ mt: 0.5 }}>
                {plan.routes.map((r) => (
                  <RouteCard
                    key={r.id}
                    route={r}
                    hos={plan.request.hos}
                    selected={r.id === selected}
                    onSelect={() => setSelected(r.id)}
                  />
                ))}
              </Stack>

              {plan.warnings.length > 0 && (
                <Stack spacing={1} sx={{ mt: 2 }}>
                  {plan.warnings.map((w) => (
                    <Alert key={w} severity="info" icon={<InfoOutlined fontSize="small" />} sx={{ py: 0 }}>
                      <Typography variant="caption">{w}</Typography>
                    </Alert>
                  ))}
                </Stack>
              )}

              <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
                Click a coloured checkpoint on the map for its ETA, forecast and the rule that set its level.
                Routing: {plan.meta.sources.routing}. Weather: {plan.meta.sources.weather}.
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      <Box component="main" sx={{ position: 'relative', flex: 1, minHeight: { xs: '62vh', md: 'auto' } }}>
        <MapView onReady={setController} onSelectRoute={setSelected} />
        {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 }} />}
        {plan && <Legend metric={metric} heatVisible={heatVisible} />}
        {plan && (
          <TimelineControls
            key={plan.departure_utc + plan.routes.map((r) => r.id + r.distance_mi).join()}
            plan={plan}
            controller={controller}
            metric={metric}
            onMetric={setMetric}
            heatVisible={heatVisible}
            onHeatVisible={setHeatVisible}
          />
        )}
        {!plan && !loading && (
          <Paper sx={{ position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)', px: 2, py: 1.25, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary">Routes, checkpoints and a 48-hour weather heatmap appear here.</Typography>
          </Paper>
        )}
      </Box>
    </Box>
  )
}
