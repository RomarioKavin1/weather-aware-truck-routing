import type { Place, Plan, PlanRequest } from './types'

export class ApiError extends Error {
  fieldErrors: Record<string, string>

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.fieldErrors = fieldErrors
  }
}

function flattenErrors(body: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    for (const [k, v] of Object.entries(body)) {
      if (Array.isArray(v) && typeof v[0] === 'string') out[prefix ? `${prefix}.${k}` : k] = v.join(' ')
      else Object.assign(out, flattenErrors(v, prefix ? `${prefix}.${k}` : k))
    }
  }
  return out
}

async function parse<T>(resp: Response): Promise<T> {
  const body = await resp.json().catch(() => ({}))
  if (resp.ok) return body as T
  if (body && typeof body.detail === 'string') throw new ApiError(body.detail)
  const fields = flattenErrors(body)
  const first = Object.values(fields)[0]
  throw new ApiError(first ?? `Request failed (HTTP ${resp.status})`, fields)
}

export async function fetchPlan(req: PlanRequest, signal?: AbortSignal): Promise<Plan> {
  const resp = await fetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  })
  return parse<Plan>(resp)
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const resp = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { signal })
  return parse<Place[]>(resp)
}
