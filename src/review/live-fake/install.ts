import { readNextCycleRecovery, storeNextCycleRecovery } from '../../coach-excel-next-cycle-recovery'
import { athleteIds, coachAccount, fixtureId, gymId } from './seed'
import { handleSupabase, seedSupabaseSession, signedOutKey, supabaseOrigin } from './supabase'
import { liveStore, type LiveStore } from './state'
import { handleWorker, type UnhandledRequest } from './worker'

export const workerOrigin = 'https://fake-worker.unrack.invalid'
export { supabaseOrigin }

const PUBLISH_LATENCY_MS = 1500

declare global {
  interface Window {
    __liveFakeUnhandled?: UnhandledRequest[]
  }
}

export function liveFakeFetch(options: {
  origin: string; request: typeof fetch; store: LiveStore; unhandled: UnhandledRequest[]; latency?: number; failRosterOnce?: boolean; failWorkspaceOnce?: boolean; onSignOut?: () => void
}): typeof fetch {
  let failRoster = options.failRosterOnce
  let failWorkspace = options.failWorkspaceOnce
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), options.origin)
    if (url.origin === options.origin) return options.request(input, { ...init, redirect: 'error' })
    if (url.origin !== workerOrigin && url.origin !== supabaseOrigin) {
      console.warn('[live-fake] blocked external request', url.href)
      throw new TypeError('Failed to fetch')
    }
    const req = new Request(input, init)
    req.signal.throwIfAborted()
    // Decided when the request starts: StrictMode sends the first read twice and ignores one of them.
    const failThisWorkspace = failWorkspace && url.origin === workerOrigin && url.pathname === '/api/coach-navigation-gyms-v4'
    const publishing = url.origin === workerOrigin && (url.pathname === '/api/coach-excel-beta-publish-v2' || url.pathname === '/api/coach-cycle-running-update-v1')
    const latency = publishing ? PUBLISH_LATENCY_MS : options.latency
    if (latency) await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(req.signal.reason) }
      const timer = setTimeout(() => { req.signal.removeEventListener('abort', abort); resolve() }, latency)
      req.signal.addEventListener('abort', abort, { once: true })
    })
    req.signal.throwIfAborted()
    let body = {}
    if (req.body) {
      try {
        const value: unknown = await req.json()
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error()
        body = value
      } catch { return Response.json({ error: 'invalid_request_body' }, { status: 400 }) }
    }
    req.signal.throwIfAborted()
    if (failRoster && url.origin === workerOrigin && url.pathname === '/api/coach-dashboard-roster-page-v4') {
      failRoster = false
      return Response.json({ error: 'request_rejected' }, { status: 503 })
    }
    if (failThisWorkspace) {
      failWorkspace = false
      return Response.json({ error: 'request_rejected' }, { status: 503 })
    }
    if (url.origin === workerOrigin) return handleWorker(options.store, req, body, options.unhandled)
    const response = handleSupabase(url, req.method, body, req.headers, options.onSignOut)
    if (response.status === 501) options.unhandled.push({ route: `${req.method} ${url.pathname}`, body })
    return response
  }
}

// Represent the seeded queue as a send made in this browser, so the production
// Publish details dialog can read its status and cancel it on the first visit.
export function seedQueuedRecovery(store: LiveStore, athleteId = athleteIds.pilot, requestId = fixtureId(28)) {
  const scope = { gym: gymId, athlete: athleteId }
  const athlete = store.read().athletes[scope.athlete]
  if (athlete?.queued !== requestId) return
  const saved = readNextCycleRecovery(coachAccount.subject, scope)
  if (saved && (saved.input.request_id !== athlete.queued || saved.predecessorId === athlete.running?.assignment)) return
  const publication = store.read().publications[athlete.queued]
  const { result, program } = publication
  storeNextCycleRecovery(coachAccount.subject, scope, {
    contract: 'coach-excel-pending/3', resolved: true, rejected: false,
    queueId: result.queue_id, name: program.source.intake.name,
    predecessorId: athlete.running?.assignment ?? null, predecessorName: athlete.running?.source.intake.name ?? null,
    input: { ...scope, draft: program.draft, expected_revision: program.revision,
      expected_review_hash: publication.sourceHash, expected_gate_epoch: 1,
      expected_queue_version: result.queue_version - 1, request_id: result.request_id },
  }, result.request_id)
}

let installed = false
export function installLiveFake() {
  if (installed) return
  const unhandled = window.__liveFakeUnhandled = []
  const store = liveStore()
  window.fetch = liveFakeFetch({
    origin: window.location.origin, request: window.fetch.bind(window), store, unhandled, latency: 150,
    failRosterOnce: new URLSearchParams(window.location.search).get('rosterFailure') === 'once',
    failWorkspaceOnce: new URLSearchParams(window.location.search).get('workspaceFailure') === 'once',
    onSignOut: () => window.sessionStorage.setItem(signedOutKey, '1'),
  })
  try { seedSupabaseSession(window.localStorage, window.sessionStorage) } catch { /* AuthProvider handles unavailable storage. */ }
  try { seedQueuedRecovery(store) } catch { /* The production recovery UI owns storage errors. */ }
  installed = true
}
