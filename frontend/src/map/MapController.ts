/**
 * Imperative wrapper around MapLibre. React components call methods on this
 * class; nothing here re-renders React. The heatmap time slider only swaps a
 * paint expression (no data upload), which keeps scrubbing at 60 fps.
 */
import * as maplibregl from 'maplibre-gl'
import {
  type ExpressionSpecification,
  type GeoJSONSource,
  type LngLatBoundsLike,
  type MapGeoJSONFeature,
} from 'maplibre-gl'
import type { Checkpoint, HeatMetric, Plan, Route } from '../api/types'
import { LEVEL_COLOR, LEVEL_INK, LEVEL_LABEL, METRIC_RAMP, METRIC_VISIBLE_AT } from '../lib/risk'
import { positionAt } from '../lib/track'
import { splitBySegments } from './geometry'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// MapLibre v6 locates its worker relative to its own module URL, which breaks
// once Vite bundles it. Point it at the worker file explicitly.
maplibregl.setWorkerUrl(workerUrl)

const STYLE_URL = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' }
const SOURCES = ['heat', 'routes', 'risk-segments', 'checkpoints', 'endpoints']
const UNDER_LABELS = ['heat'] // drawn below basemap labels so place names stay readable

/** Colours of the app's own layers, per theme (paper casing, ink endpoints). */
const INK = {
  light: { paper: '#FBFBFA', ink: '#0B0D0E', alt: '#8C9196', altHover: '#3B3F43' },
  dark: { paper: '#141618', ink: '#ECEDEE', alt: '#6B7177', altHover: '#C9CDD1' },
}
const METRIC_KEY: Record<HeatMetric, string> = { risk: 'r', wind: 'w', rain: 'p', snow: 's' }
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

export interface ControllerCallbacks {
  onSelectRoute: (id: string) => void
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function fmt(v: number | null, digits: number, unit: string): string {
  return v === null ? '–' : `${v.toFixed(digits)} ${unit}`
}

function checkpointPopupHtml(cp: Checkpoint, routeName: string): string {
  const color = LEVEL_COLOR[cp.level]
  return `
    <div class="cp-popup">
      <div class="cp-head">
        <span class="cp-badge" style="color:${LEVEL_INK[cp.level]}"><i style="background:${color}"></i>${LEVEL_LABEL[cp.level]}</span>
        <span class="cp-sub">${escapeHtml(routeName)} · mile ${cp.mile.toFixed(0)}</span>
      </div>
      <div class="cp-eta">${escapeHtml(cp.eta_local)} <span>${escapeHtml(cp.eta_tz)}</span>
        <em>+${cp.hours_from_departure.toFixed(1)} h</em></div>
      <table>
        <tr><td>Wind</td><td>${fmt(cp.wind_mph, 1, 'mph')}${cp.gust_mph !== null ? ` <small class="cp-gust">gust ${cp.gust_mph.toFixed(0)}</small>` : ''}</td></tr>
        <tr><td>Rain</td><td>${fmt(cp.rain_in_hr, 2, 'in/hr')}</td></tr>
        <tr><td>Snow</td><td>${fmt(cp.snow_in_hr, 2, 'in/hr')}</td></tr>
      </table>
      <ul>${cp.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
    </div>`
}

function truckElement(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'truck-marker'
  el.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="currentColor" d="M3 6h11v9H3zM14 9h4l3 3v3h-7zM6.5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4m11 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4"/></svg>`
  el.setAttribute('aria-label', 'Truck position at selected time')
  return el
}

export class MapController {
  private map: maplibregl.Map
  private ready: Promise<void>
  private callbacks: ControllerCallbacks
  private plan: Plan | null = null
  private selected: string | null = null
  private metric: HeatMetric = 'risk'
  private time = 0
  private heatVisible = true
  private dark: boolean
  private popup = new maplibregl.Popup({ closeButton: true, maxWidth: '290px', offset: 10 })
  private hoverPopup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8, className: 'route-hover' })
  private truck: maplibregl.Marker
  private badges: maplibregl.Marker[] = []
  private pendingFrame = 0

  constructor(container: HTMLElement, callbacks: ControllerCallbacks, dark = false) {
    this.callbacks = callbacks
    this.dark = dark
    this.map = new maplibregl.Map({
      container,
      style: STYLE_URL[dark ? 'dark' : 'light'],
      center: [-96, 39],
      zoom: 3.6,
      attributionControl: { compact: true },
      fadeDuration: 0,
    })
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    this.map.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'top-right')
    this.truck = new maplibregl.Marker({ element: truckElement() }).setLngLat([0, 0])
    this.ready = new Promise((resolve) => this.map.once('load', () => {
      this.setupLayers()
      this.applyThemePaint()
      resolve()
    }))
  }

  destroy() {
    cancelAnimationFrame(this.pendingFrame)
    this.map.remove()
  }

  resize() {
    this.map.resize()
  }

  /** Space the floating panels cover, so fitting the plan keeps routes visible. */
  private padding = { top: 60, bottom: 150, left: 50, right: 60 }
  setPadding(p: { top: number; bottom: number; left: number; right: number }) {
    this.padding = p
  }

  /**
   * Swap the basemap for the theme. The app's sources and layers are carried
   * into the new style (heat stays under the labels), so nothing is rebuilt.
   */
  async setDark(dark: boolean) {
    await this.ready
    if (dark === this.dark) return
    this.dark = dark
    this.map.setStyle(STYLE_URL[dark ? 'dark' : 'light'], {
      transformStyle: (prev, next) => {
        if (!prev) return next
        const ours = new Set(SOURCES)
        const custom = prev.layers.filter((l) => 'source' in l && ours.has(l.source as string))
        const sources = { ...next.sources }
        for (const id of SOURCES) if (prev.sources[id]) sources[id] = prev.sources[id]
        const layers = [...next.layers]
        const at = layers.findIndex((l) => l.type === 'symbol')
        layers.splice(at < 0 ? layers.length : at, 0, ...custom.filter((l) => UNDER_LABELS.includes(l.id)))
        layers.push(...custom.filter((l) => !UNDER_LABELS.includes(l.id)))
        return { ...next, sources, layers }
      },
    })
    this.map.once('style.load', () => this.applyThemePaint())
  }

  private applyThemePaint() {
    const c = INK[this.dark ? 'dark' : 'light']
    const m = this.map
    m.setPaintProperty('routes-alt-casing', 'line-color', c.paper)
    m.setPaintProperty('routes-alt', 'line-color', ['case', ['boolean', ['feature-state', 'hover'], false], c.altHover, c.alt])
    m.setPaintProperty('route-selected-casing', 'line-color', c.paper)
    m.setPaintProperty('checkpoints', 'circle-stroke-color', c.paper)
    m.setPaintProperty('endpoints', 'circle-color', c.ink)
    m.setPaintProperty('endpoints', 'circle-stroke-color', c.paper)
    m.setPaintProperty('endpoints-label', 'text-color', c.ink)
    m.setPaintProperty('endpoints-label', 'text-halo-color', c.paper)
  }

  // ---------- setup ----------

  private setupLayers() {
    const m = this.map
    const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id

    m.addSource('heat', { type: 'geojson', data: EMPTY })
    m.addSource('routes', { type: 'geojson', data: EMPTY })
    m.addSource('risk-segments', { type: 'geojson', data: EMPTY })
    m.addSource('checkpoints', { type: 'geojson', data: EMPTY })
    m.addSource('endpoints', { type: 'geojson', data: EMPTY })

    // Heatmap goes under the basemap labels so place names stay readable.
    m.addLayer({
      id: 'heat',
      type: 'circle',
      source: 'heat',
      paint: { 'circle-blur': 1, 'circle-radius': 10, 'circle-opacity': 0, 'circle-color': '#000' },
    }, firstSymbol)

    // Unselected routes: grey, clickable.
    m.addLayer({
      id: 'routes-alt-casing', type: 'line', source: 'routes',
      filter: ['!=', ['get', 'selected'], true],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 },
    })
    m.addLayer({
      id: 'routes-alt', type: 'line', source: 'routes',
      filter: ['!=', ['get', 'selected'], true],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#37474f', '#78909c'],
        'line-width': 4,
      },
    })
    // Selected route: white casing + segments coloured by risk level.
    m.addLayer({
      id: 'route-selected-casing', type: 'line', source: 'routes',
      filter: ['==', ['get', 'selected'], true],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 11 },
    })
    m.addLayer({
      id: 'route-selected', type: 'line', source: 'risk-segments',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['match', ['get', 'level'],
          ...Object.entries(LEVEL_COLOR).flat(), '#9AA0A6'] as unknown as ExpressionSpecification,
        'line-width': 6,
      },
    })

    m.addLayer({
      id: 'checkpoints', type: 'circle', source: 'checkpoints',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3.5, 8, 6, 12, 8],
        'circle-color': ['match', ['get', 'level'],
          ...Object.entries(LEVEL_COLOR).flat(), '#9AA0A6'] as unknown as ExpressionSpecification,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    })

    m.addLayer({
      id: 'endpoints', type: 'circle', source: 'endpoints',
      paint: { 'circle-radius': 8, 'circle-color': '#0F3D3E', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 },
    })
    m.addLayer({
      id: 'endpoints-label', type: 'symbol', source: 'endpoints',
      layout: {
        'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 13,
        'text-offset': [0, 1.3], 'text-anchor': 'top',
      },
      paint: { 'text-color': '#0F3D3E', 'text-halo-color': '#fff', 'text-halo-width': 2 },
    })

    // Interaction
    m.on('click', 'checkpoints', (e) => this.openCheckpoint(e.features?.[0]))
    m.on('click', 'routes-alt', (e) => {
      const id = e.features?.[0]?.properties?.id
      if (id) this.callbacks.onSelectRoute(id)
    })
    let hovered: string | number | undefined
    m.on('mousemove', 'routes-alt', (e) => {
      const f = e.features?.[0]
      if (!f) return
      if (hovered !== undefined) m.setFeatureState({ source: 'routes', id: hovered }, { hover: false })
      hovered = f.id
      m.setFeatureState({ source: 'routes', id: hovered! }, { hover: true })
      m.getCanvas().style.cursor = 'pointer'
      this.hoverPopup.setLngLat(e.lngLat).setHTML(`<b>${escapeHtml(f.properties.name)}</b> · click to inspect`).addTo(m)
    })
    m.on('mouseleave', 'routes-alt', () => {
      if (hovered !== undefined) m.setFeatureState({ source: 'routes', id: hovered }, { hover: false })
      hovered = undefined
      m.getCanvas().style.cursor = ''
      this.hoverPopup.remove()
    })
    m.on('mouseenter', 'checkpoints', () => { m.getCanvas().style.cursor = 'pointer' })
    m.on('mouseleave', 'checkpoints', () => { m.getCanvas().style.cursor = '' })
  }

  private openCheckpoint(f: MapGeoJSONFeature | undefined) {
    if (!f || !this.plan) return
    const route = this.plan.routes.find((r) => r.id === f.properties.route_id)
    const cp = route?.checkpoints[f.properties.index as number]
    if (!route || !cp) return
    this.popup.setLngLat([cp.lon, cp.lat]).setHTML(checkpointPopupHtml(cp, route.name)).addTo(this.map)
  }

  // ---------- data ----------

  /** `time`: initial timeline hours (from a shared link), 0 = departure. */
  async setPlan(plan: Plan | null, time = 0) {
    await this.ready
    this.plan = plan
    this.popup.remove()
    if (!plan) {
      for (const s of ['heat', 'routes', 'risk-segments', 'checkpoints', 'endpoints']) this.source(s).setData(EMPTY)
      this.truck.remove()
      this.renderBadges()
      return
    }
    // Keep the selection if the new plan has that route: App applies any change
    // through setSelected, which skips an id that is already selected.
    if (!plan.routes.some((r) => r.id === this.selected)) this.selected = plan.recommended_route_id
    this.time = time

    // Heat cells: flat properties r0..r48 etc., missing values as -1.
    const features: GeoJSON.Feature[] = plan.heatmap.cells.map((c) => {
      const props: Record<string, number> = {}
      for (let h = 0; h <= plan.heatmap.hours; h++) {
        props[`r${h}`] = c.r[h]
        props[`w${h}`] = c.w[h] ?? -1
        props[`p${h}`] = c.p[h] ?? -1
        props[`s${h}`] = c.s[h] ?? -1
      }
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [c.lon, c.lat] }, properties: props }
    })
    this.source('heat').setData({ type: 'FeatureCollection', features })
    this.updateHeatRadius()

    const { origin, destination } = plan.request
    this.source('endpoints').setData({
      type: 'FeatureCollection',
      features: [origin, destination].map((p) => ({
        type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        properties: { label: p.label.split(',')[0] },
      })),
    })

    this.renderBadges()
    this.renderRoutes()
    this.applyHeatPaint()
    this.updateTruck()
    this.fitToPlan()
  }

  async setSelected(id: string) {
    await this.ready
    if (this.selected === id) return
    this.selected = id
    this.popup.remove()
    this.renderRoutes()
    this.updateTruck()
  }

  private source(id: string): GeoJSONSource {
    return this.map.getSource(id) as GeoJSONSource
  }

  private selectedRoute(): Route | undefined {
    return this.plan?.routes.find((r) => r.id === this.selected)
  }

  /** A lettered, clickable badge on each route so they can be told apart and picked on the map. */
  private renderBadges() {
    for (const b of this.badges) b.remove()
    this.badges = []
    if (!this.plan) return
    const n = this.plan.routes.length
    this.plan.routes.forEach((r, i) => {
      // Stagger badge positions along the routes so they don't stack where routes overlap.
      const at = r.geometry[Math.floor(r.geometry.length * (0.3 + (0.4 * i) / Math.max(1, n - 1)))]
      const el = document.createElement('button')
      el.className = 'route-badge'
      el.textContent = r.id
      el.title = `${r.name}${r.recommended ? ' (recommended)' : ''}`
      el.setAttribute('aria-label', `Select ${r.name}`)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        this.callbacks.onSelectRoute(r.id)
      })
      this.badges.push(new maplibregl.Marker({ element: el }).setLngLat(at).addTo(this.map))
    })
    this.updateBadges()
  }

  private updateBadges() {
    this.badges.forEach((b, i) => {
      const r = this.plan?.routes[i]
      const el = b.getElement()
      el.classList.toggle('selected', r?.id === this.selected)
      el.classList.toggle('recommended', !!r?.recommended)
    })
  }

  private renderRoutes() {
    this.updateBadges()
    const plan = this.plan
    if (!plan) return
    this.source('routes').setData({
      type: 'FeatureCollection',
      features: plan.routes.map((r, i) => ({
        type: 'Feature', id: i,
        geometry: { type: 'LineString', coordinates: r.geometry },
        properties: { id: r.id, name: r.name, selected: r.id === this.selected },
      })),
    })
    const route = this.selectedRoute()
    this.source('risk-segments').setData(route ? splitBySegments(route) : EMPTY)
    this.source('checkpoints').setData({
      type: 'FeatureCollection',
      features: (route?.checkpoints ?? []).map((cp, index) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [cp.lon, cp.lat] },
        properties: { route_id: route!.id, index, level: cp.level },
      })),
    })
  }

  fitToPlan() {
    if (!this.plan) return
    const b = new maplibregl.LngLatBounds()
    for (const r of this.plan.routes) for (const c of r.geometry) b.extend(c)
    this.map.fitBounds(b as LngLatBoundsLike, { padding: this.padding, duration: 900 })
  }

  // ---------- heatmap ----------

  async setHeatVisible(visible: boolean) {
    await this.ready
    this.heatVisible = visible
    this.map.setLayoutProperty('heat', 'visibility', visible ? 'visible' : 'none')
    if (visible) this.applyHeatPaint() // time may have moved while hidden
  }

  async setMetric(metric: HeatMetric) {
    await this.ready
    this.metric = metric
    this.applyHeatPaint()
  }

  /** Called on every slider move / animation frame. Coalesced to one update per frame. */
  setTime(hours: number) {
    this.time = hours
    if (this.pendingFrame) return
    this.pendingFrame = requestAnimationFrame(() => {
      this.pendingFrame = 0
      if (!this.map.isStyleLoaded() || !this.plan) return
      if (this.heatVisible) this.applyHeatPaint()
      this.updateTruck()
    })
  }

  private updateHeatRadius() {
    if (!this.plan) return
    const cells = this.plan.heatmap.cells
    const lat = cells.length ? cells.reduce((s, c) => s + c.lat, 0) / cells.length : 40
    const cellMeters = this.plan.heatmap.cell_deg * 111_320
    // Radius (px) at zoom 0 so a circle slightly overlaps its neighbours.
    const r0 = (cellMeters * 1.25) / (78_271.5 * Math.cos((lat * Math.PI) / 180))
    this.map.setPaintProperty('heat', 'circle-radius',
      ['interpolate', ['exponential', 2], ['zoom'], 0, r0, 12, r0 * 4096])
  }

  private applyHeatPaint() {
    if (!this.plan) return
    const key = METRIC_KEY[this.metric]
    const maxH = this.plan.heatmap.hours
    const t = Math.min(Math.max(this.time, 0), maxH)
    const h0 = Math.floor(t)
    const h1 = Math.min(h0 + 1, maxH)
    const f = t - h0
    const a: ExpressionSpecification = ['get', `${key}${h0}`]
    const b: ExpressionSpecification = ['get', `${key}${h1}`]
    // Continuous measurements blend between neighbouring forecast hours for
    // smooth scrubbing. Risk levels are categories, so they use the nearest
    // hour: a blend of Low and No Travel would show High, which never occurs.
    const nearest = f < 0.5 ? a : b
    const value: ExpressionSpecification = this.metric === 'risk' ? nearest : ['+', ['*', a, 1 - f], ['*', b, f]]
    const missing: ExpressionSpecification = this.metric === 'risk' ? ['<', nearest, 0] : ['any', ['<', a, 0], ['<', b, 0]]

    const ramp = METRIC_RAMP[this.metric].stops.flat()
    const visibleAt = METRIC_VISIBLE_AT[this.metric]
    this.map.setPaintProperty('heat', 'circle-color',
      ['interpolate', ['linear'], value, ...ramp] as unknown as ExpressionSpecification)
    this.map.setPaintProperty('heat', 'circle-opacity', ['case', missing, 0,
      ['interpolate', ['linear'], value, 0, 0.05, visibleAt * 0.4, 0.3, visibleAt, 0.6]])
  }

  // ---------- truck ----------

  private updateTruck() {
    const route = this.selectedRoute()
    const pos = route ? positionAt(route, this.time * 3600) : null
    if (!pos) {
      this.truck.remove()
      return
    }
    this.truck.setLngLat([pos.lon, pos.lat])
    if (!this.truck.getElement().isConnected) this.truck.addTo(this.map)
  }

  /** Fly to a checkpoint of the selected route and open its popup. */
  async focusCheckpoint(routeId: string, index: number) {
    await this.ready
    const route = this.plan?.routes.find((r) => r.id === routeId)
    const cp = route?.checkpoints[index]
    if (!route || !cp) return
    this.map.flyTo({ center: [cp.lon, cp.lat], zoom: Math.max(this.map.getZoom(), 8), duration: 700 })
    this.popup.setLngLat([cp.lon, cp.lat]).setHTML(checkpointPopupHtml(cp, route.name)).addTo(this.map)
  }
}
