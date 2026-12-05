import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import LightModeOutlined from '@mui/icons-material/LightModeOutlined'
import LinkRounded from '@mui/icons-material/LinkRounded'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import Skeleton from '@mui/material/Skeleton'
import Snackbar from '@mui/material/Snackbar'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useColorScheme, useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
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
import { Verdict } from './components/Verdict'
import { buildTripLink, isCompleteTrip, parseTripLink, type LinkView } from './lib/shareLink'
import { exampleForm, formFromRequest, requestFromForm, requestFromPlan, type TripForm } from './lib/tripForm'
import type { MapController } from './map/MapController'
import { nums } from './theme'

const SHEET_WIDTH = 392
const INSET = 12

const short = (label: string) => label.split(',')[0]

/** The planned trip in one line, with Edit to reopen the form. */
function TripSummary({ plan, onEdit }: { plan: Plan; onEdit: () => void }) {
  const r = plan.request
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="h3" noWrap>{short(r.origin.label)} → {short(r.destination.label)}</Typography>
        <Typography sx={{ ...nums, fontSize: '0.78rem', color: 'text.secondary' }} noWrap>
          {plan.departure_local} · {r.weight_lb.toLocaleString('en-US')} lb · {r.interval_mi} mi{r.hos ? ' · rest' : ''}
        </Typography>
      </Box>
      <Button size="small" variant="outlined" startIcon={<EditOutlined fontSize="small" />} onClick={onEdit} sx={{ flexShrink: 0 }}>
        Edit
      </Button>
    </Stack>
  )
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
  const [editing, setEditing] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const { mode, systemMode, setMode } = useColorScheme()
  const dark = (mode === 'system' ? systemMode : mode) === 'dark'
  const wide = useMediaQuery(useTheme().breakpoints.up('md'))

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
      setEditing(false)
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

  useEffect(() => { controller?.setDark(dark) }, [controller, dark])
  useEffect(() => {
    // Keep fitted routes clear of the floating sheet and timeline.
    controller?.setPadding(wide
      ? { top: 64, bottom: 170, left: SHEET_WIDTH + INSET + 48, right: 64 }
      : { top: 56, bottom: 150, left: 28, right: 28 })
  }, [controller, wide])
  useEffect(() => { controller?.setPlan(plan, initialTime) }, [controller, plan, initialTime])
  useEffect(() => { if (selected) controller?.setSelected(selected) }, [controller, selected])
  useEffect(() => { controller?.setMetric(metric) }, [controller, metric])
  useEffect(() => { controller?.setHeatVisible(heatVisible) }, [controller, heatVisible])

  const selectedRoute = plan?.routes.find((r) => r.id === selected) ?? null
  const showForm = !plan || editing

  return (
    <Box sx={{ position: 'relative', height: { md: '100vh' }, display: { xs: 'flex', md: 'block' }, flexDirection: 'column', bgcolor: 'background.default' }}>
      <Box component="main" sx={{ position: { xs: 'relative', md: 'absolute' }, inset: { md: 0 }, height: { xs: '68vh', md: 'auto' }, order: { xs: 2 } }}>
        <MapView onReady={setController} onSelectRoute={setSelected} dark={dark} />
        {loading && <LinearProgress color="inherit" sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, zIndex: 3 }} />}
        {plan && (
          <Box sx={{ position: 'absolute', top: INSET, right: { xs: 52, md: 56 }, left: { xs: INSET, md: 'auto' }, display: 'flex', justifyContent: 'flex-end', pointerEvents: 'none' }}>
            <Legend metric={metric} heatVisible={heatVisible} />
          </Box>
        )}
        {plan && (
          <Box
            sx={{
              position: 'absolute', bottom: { xs: 30, md: 34 }, right: { xs: INSET, md: 16 },
              left: { xs: INSET, md: SHEET_WIDTH + INSET * 2 + 4 }, display: 'flex', justifyContent: 'center', pointerEvents: 'none',
            }}
          >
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
          </Box>
        )}
      </Box>

      {/* Desktop: one floating sheet. Phone: trip, then map, then results. */}
      <Box
        component="aside"
        sx={{
          display: { xs: 'contents', md: 'flex' }, flexDirection: 'column', position: { md: 'absolute' }, zIndex: 2,
          top: INSET, left: INSET, width: { md: SHEET_WIDTH }, maxHeight: { md: `calc(100vh - ${INSET * 2}px)` },
          bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '14px',
          boxShadow: 'var(--sheet-shadow)', overflow: 'hidden',
        }}
      >
        <Box sx={{ order: { xs: 1 }, flexShrink: 0, bgcolor: 'background.paper', px: 2, pt: 1.5, pb: 2 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.75 }}>
            <Box component="img" src="/favicon.svg" alt="" sx={{ width: 22, height: 22, borderRadius: '6px', filter: dark ? 'invert(1)' : 'none' }} />
            <Typography variant="h1" sx={{ flex: 1 }}>Weather-Aware Truck Routing</Typography>
            {plan && (
              <Tooltip title="Copy a link to this plan">
                <IconButton size="small" onClick={copyLink} aria-label="Copy link to this plan" sx={{ color: 'text.secondary' }}>
                  <LinkRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={dark ? 'Light theme' : 'Dark theme'}>
              <IconButton size="small" onClick={() => setMode(dark ? 'light' : 'dark')} aria-label="Toggle dark theme" sx={{ color: 'text.secondary', mr: -0.5 }}>
                {dark ? <LightModeOutlined fontSize="small" /> : <DarkModeOutlined fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Stack>

          <Collapse in={!showForm} timeout={220} unmountOnExit>
            {plan && <TripSummary plan={plan} onEdit={() => setEditing(true)} />}
          </Collapse>
          <Collapse in={showForm} timeout={220}>
            <PlanForm
              value={form}
              onChange={setForm}
              loading={loading}
              fieldErrors={fieldErrors}
              onSubmit={(f) => submit(requestFromForm(f))}
              onExample={runExample}
            />
            {plan && (
              <Button size="small" onClick={() => setEditing(false)} sx={{ mt: 1, color: 'text.secondary' }}>
                Cancel
              </Button>
            )}
          </Collapse>
        </Box>

        <Box
          sx={{ order: { xs: 3 }, minHeight: 0, overflowY: { md: 'auto' }, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider' }}
          aria-live="polite"
        >
          {(error || notice) && (
            <Stack spacing={1} sx={{ px: 2, pt: 2 }}>
              {error && <Alert severity="error" variant="outlined">{error}</Alert>}
              {notice && <Alert severity="info" variant="outlined" onClose={() => setNotice(null)}>{notice}</Alert>}
            </Stack>
          )}

          {loading && !plan && (
            <Stack spacing={1.25} sx={{ p: 2 }}>
              <Skeleton variant="rounded" height={22} width="60%" />
              <Skeleton variant="rounded" height={14} />
              {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={64} />)}
            </Stack>
          )}

          {!plan && !loading && !error && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              Plan a trip to compare three truck routes by the forecast at the hour you reach each checkpoint. <b>Try example</b> runs Dallas → Memphis with a 42,000 lb load.
            </Typography>
          )}

          {plan && (
            <Box key={planVersion} className="rise" sx={{ opacity: loading ? 0.45 : 1, transition: 'opacity 200ms', '& > section': { px: 2, py: 2 }, '& > section + section': { borderTop: '1px solid', borderColor: 'divider' } }}>
              <section>
                <Verdict plan={plan} />
              </section>

              {plan.departure_advice && (
                <section>
                  <DepartureAdvice
                    advice={plan.departure_advice}
                    departureUtc={plan.departure_utc}
                    originTz={plan.origin_tz}
                    disabled={loading}
                    onPlanAt={planAt}
                  />
                </section>
              )}

              <section>
                <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 0.75 }}>
                  <Typography variant="h3" component="h2">Routes</Typography>
                  <Typography sx={{ ...nums, fontSize: '0.75rem', color: 'text.secondary' }}>
                    Leaving {plan.departure_local} {plan.departure_tz}
                  </Typography>
                </Stack>
                <Stack spacing={0.25} sx={{ mx: -1.25 }}>
                  {plan.routes.map((r) => (
                    <RouteCard key={r.id} route={r} hos={plan.request.hos} selected={r.id === selected} onSelect={() => setSelected(r.id)} />
                  ))}
                </Stack>
              </section>

              {selectedRoute && (
                <section>
                  <ButtonBase
                    onClick={() => setDetailOpen((v) => !v)}
                    aria-expanded={detailOpen}
                    sx={{ width: '100%', justifyContent: 'space-between', borderRadius: '8px', mx: -1, px: 1, py: 0.5, boxSizing: 'content-box', '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <Typography variant="h3" component="h2">Checkpoints along {selectedRoute.name}</Typography>
                    <ExpandMoreRounded
                      fontSize="small"
                      sx={{ color: 'text.secondary', transition: 'transform 200ms var(--ease-out)', transform: detailOpen ? 'rotate(180deg)' : 'none' }}
                    />
                  </ButtonBase>
                  <Collapse in={detailOpen} timeout={220} unmountOnExit>
                    <Box sx={{ pt: 1.5 }}>
                      <RouteDetail route={selectedRoute} onFocusCheckpoint={(i) => controller?.focusCheckpoint(selectedRoute.id, i)} />
                    </Box>
                  </Collapse>
                </section>
              )}

              <section>
                {plan.warnings.length > 0 && (
                  <Stack spacing={0.75} sx={{ mb: 1.5 }}>
                    {plan.warnings.map((w) => (
                      <Stack key={w} direction="row" spacing={0.75} sx={{ color: 'text.secondary' }}>
                        <InfoOutlined sx={{ fontSize: 15, mt: '2px' }} />
                        <Typography variant="caption">{w}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                )}
                <Typography variant="caption" color="text.secondary" component="p">
                  Click a checkpoint, here or on the map, for its ETA, forecast and the rule that set its level.
                  Routing: {plan.meta.sources.routing}. Weather: {plan.meta.sources.weather}.
                </Typography>
              </section>
            </Box>
          )}
        </Box>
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
