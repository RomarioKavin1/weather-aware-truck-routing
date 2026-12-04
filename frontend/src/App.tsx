import InfoOutlined from '@mui/icons-material/InfoOutlined'
import LinkRounded from '@mui/icons-material/LinkRounded'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import Paper from '@mui/material/Paper'
import Skeleton from '@mui/material/Skeleton'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, fetchPlan } from './api/client'
import type { HeatMetric, Plan, PlanRequest } from './api/types'
import { DepartureAdvice } from './components/DepartureAdvice'
import { Legend } from './components/Legend'
import { MapView } from './components/MapView'
import { PlanForm } from './components/PlanForm'
import { RouteCard } from './components/RouteCard'
import { RouteDetail } from './components/RouteDetail'
import { TimelineControls } from './components/TimelineControls'
import { buildTripLink, isCompleteTrip, parseTripLink, type LinkView } from './lib/shareLink'
import { exampleForm, formFromRequest, requestFromForm, requestFromPlan, type TripForm } from './lib/tripForm'
import type { MapController } from './map/MapController'

const PANEL_WIDTH = 420

function recommendationSeverity(plan: Plan): 'success' | 'warning' | 'error' {
  if (plan.all_no_travel) return 'error'
  const best = plan.routes.find((r) => r.recommended)
  const worst = best?.summary.max_level
  return worst === 'HIGH' || worst === 'SEVERE' ? 'warning' : 'success'
}

function recommendationTitle(plan: Plan): string {
  if (plan.all_no_travel) return 'No safe route at this departure time'
  const best = plan.routes.find((r) => r.recommended)
  const m = best?.summary.miles_by_level
  if (m && (m.SEVERE > 0 || m.HIGH > 0)) {
    return `Take Route ${plan.recommended_route_id}, the least risky option. Expect ${m.SEVERE > 0 ? `${m.SEVERE.toFixed(0)} Severe` : `${m.HIGH.toFixed(0)} High`} miles.`
  }
  return `Take Route ${plan.recommended_route_id}`
}

// Read once at startup: a shared link fills the form and, if complete, plans the trip.
const LINK = parseTripLink(window.location.search)
const PAST_LINK_NOTICE = "This link's departure time has passed, so the trip was planned to leave now."

interface RunOptions {
  view?: LinkView     // selected route, layer and timeline hour to restore
  fromLink?: boolean  // a past departure falls back to "leave now"
  notice?: string
}

export default function App() {
  const [controller, setController] = useState<MapController | null>(null)
  const [form, setForm] = useState<TripForm>(() => formFromRequest(LINK.trip))
  const [plan, setPlan] = useState<Plan | null>(null)
  const [planVersion, setPlanVersion] = useState(0) // remounts the timeline for every new response
  const [initialTime, setInitialTime] = useState(0) // timeline hours the new plan opens at
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [metric, setMetric] = useState<HeatMetric>('risk')
  const [heatVisible, setHeatVisible] = useState(true)
  const [copyState, setCopyState] = useState<'copied' | 'manual' | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const timeRef = useRef(0) // timeline hours last settled on; kept out of React state for playback performance
  const autoRunRef = useRef(false)

  const submit = useCallback(async function run(req: PlanRequest, opts: RunOptions = {}): Promise<void> {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError(null)
    setNotice(opts.notice ?? null)
    setFieldErrors({})
    try {
      const p = await fetchPlan(req, ctrl.signal)
      const view = opts.view ?? {}
      timeRef.current = view.t ?? 0
      setPlan(p)
      setPlanVersion((v) => v + 1)
      setInitialTime(timeRef.current)
      setSelected(view.r && p.routes.some((r) => r.id === view.r) ? view.r : p.recommended_route_id)
      if (view.m) setMetric(view.m)
    } catch (e) {
      if (ctrl.signal.aborted) return
      if (opts.fromLink && e instanceof ApiError && /in the past/.test(e.fieldErrors.departure_local ?? '')) {
        setForm((f) => ({ ...f, departure: '' }))
        return run({ ...req, departure_local: null }, { view: opts.view, notice: PAST_LINK_NOTICE })
      }
      if (e instanceof ApiError) {
        setError(e.message)
        setFieldErrors(e.fieldErrors)
      } else setError('Could not reach the server. Check your connection and retry.')
    } finally {
      if (!ctrl.signal.aborted && abortRef.current === ctrl) setLoading(false)
    }
  }, [])

  // Plan a complete shared link once on load (the ref survives StrictMode's double effect).
  useEffect(() => {
    if (autoRunRef.current || !isCompleteTrip(LINK.trip)) return
    autoRunRef.current = true
    submit(requestFromForm(formFromRequest(LINK.trip)), { view: LINK.view, fromLink: true })
  }, [submit])

  const runExample = () => {
    const f = exampleForm(form)
    setForm(f)
    submit(requestFromForm(f))
  }

  /** Re-run the current plan with another departure; the form follows. */
  const planAt = (departureLocalIso: string) => {
    if (!plan) return
    const req = requestFromPlan(plan, departureLocalIso)
    setForm(formFromRequest(req))
    submit(req)
  }

  // Keep the address bar a link to what is on screen (replaceState: no history entry per change).
  const writeLink = useCallback(() => {
    if (!plan) return
    const link = buildTripLink(requestFromPlan(plan), { r: selected ?? undefined, m: metric, t: timeRef.current })
    window.history.replaceState(null, '', link)
  }, [plan, selected, metric])
  useEffect(writeLink, [writeLink])
  const commitTime = (t: number) => {
    timeRef.current = t
    writeLink()
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopyState('copied')
    } catch {
      setCopyState('manual') // clipboard blocked (e.g. insecure context): show the link to copy by hand
    }
  }

  useEffect(() => { controller?.setPlan(plan, initialTime) }, [controller, plan, initialTime])
  useEffect(() => { if (selected) controller?.setSelected(selected) }, [controller, selected])
  useEffect(() => { controller?.setMetric(metric) }, [controller, metric])
  useEffect(() => { controller?.setHeatVisible(heatVisible) }, [controller, heatVisible])

  const selectedRoute = plan?.routes.find((r) => r.id === selected) ?? null

  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, height: { md: '100vh' }, bgcolor: 'background.paper' }}>
      {/* Desktop: one scrolling side panel. Phone: form, then map, then results. */}
      <Box
        component="aside"
        sx={{
          display: { xs: 'contents', md: 'block' },
          width: { md: PANEL_WIDTH }, flexShrink: 0, overflowY: { md: 'auto' }, bgcolor: 'background.paper',
          borderRight: { md: '1px solid' }, borderColor: { md: 'divider' },
        }}
      >
        <Box sx={{ px: 2.5, pt: 2.5, pb: 2, order: { xs: 1, md: 0 } }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: 0.5 }}>
            <Box component="img" src="/favicon.svg" alt="" sx={{ width: 28, height: 28 }} />
            <Typography variant="h1">Weather-Aware Truck Routing</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
            Compare three truck routes by forecast weather at the time you reach each checkpoint.
          </Typography>
          <PlanForm
            value={form}
            onChange={setForm}
            loading={loading}
            fieldErrors={fieldErrors}
            onSubmit={(f) => submit(requestFromForm(f))}
            onExample={runExample}
          />
        </Box>

        <Divider sx={{ display: { xs: 'none', md: 'block' } }} />

        <Box sx={{ px: 2.5, py: 2, order: { xs: 3, md: 0 } }} aria-live="polite">
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {notice && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice}</Alert>}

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
                severity={recommendationSeverity(plan)}
                icon={false}
                sx={{ mb: 2, mt: 0.5, '& .MuiAlert-message': { width: '100%' } }}
              >
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  {recommendationTitle(plan)}
                </Typography>
                <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2 }}>
                  {plan.explanation.map((line) => (
                    <Typography key={line} component="li" variant="body2">{line}</Typography>
                  ))}
                </Stack>
              </Alert>

              {plan.departure_advice && (
                <DepartureAdvice
                  advice={plan.departure_advice}
                  departureUtc={plan.departure_utc}
                  originTz={plan.origin_tz}
                  disabled={loading}
                  onPlanAt={planAt}
                />
              )}

              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="overline" color="text.secondary">
                  Routes · departing {plan.departure_local} {plan.departure_tz}
                </Typography>
                <Tooltip title="Copy a link to this plan">
                  <IconButton size="small" onClick={copyLink} aria-label="Copy link to this plan" sx={{ mr: -0.75 }}>
                    <LinkRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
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

              {selectedRoute && (
                <Box sx={{ mt: 2.5 }}>
                  <RouteDetail
                    route={selectedRoute}
                    onFocusCheckpoint={(i) => controller?.focusCheckpoint(selectedRoute.id, i)}
                  />
                </Box>
              )}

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
                Click a checkpoint (here or on the map) for its ETA, forecast and the rule that set its level.
                Routing: {plan.meta.sources.routing}. Weather: {plan.meta.sources.weather}.
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      <Box component="main" sx={{ position: 'relative', flex: 1, order: { xs: 2, md: 0 }, minHeight: { xs: '70vh', md: 'auto' } }}>
        <MapView onReady={setController} onSelectRoute={setSelected} />
        {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 }} />}
        {plan && <Legend metric={metric} heatVisible={heatVisible} />}
        {plan && (
          <TimelineControls
            key={planVersion}
            plan={plan}
            route={selectedRoute}
            controller={controller}
            metric={metric}
            onMetric={setMetric}
            heatVisible={heatVisible}
            onHeatVisible={setHeatVisible}
            initialTime={initialTime}
            onTimeCommit={commitTime}
          />
        )}
        {!plan && !loading && (
          <Paper sx={{ position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)', px: 2, py: 1.25, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary">Routes, checkpoints and a 48-hour weather heatmap appear here.</Typography>
          </Paper>
        )}
      </Box>

      <Snackbar
        open={copyState === 'copied'}
        autoHideDuration={2500}
        onClose={() => setCopyState(null)}
        message="Link copied"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      />
      <Snackbar open={copyState === 'manual'} onClose={() => setCopyState(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Alert severity="info" onClose={() => setCopyState(null)} sx={{ width: 380, '& .MuiAlert-message': { flex: 1 } }}>
          <Typography variant="body2" sx={{ mb: 1 }}>Copy this link to share the plan:</Typography>
          <TextField
            value={window.location.href}
            autoFocus
            slotProps={{ htmlInput: { readOnly: true, 'aria-label': 'Link to this plan' } }}
            onFocus={(e) => e.target.select()}
          />
        </Alert>
      </Snackbar>
    </Box>
  )
}
