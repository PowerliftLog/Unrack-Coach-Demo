import { isCoachLibraryTemplateInput, libraryTemplateOperationForPath } from '../../lib/coach-library-template-api'
import { libraryTemplateRoutes } from './library-templates'
import { gymId } from './seed'
import { canonical } from '../../lib/coach-excel-beta-contract'
import { athleteRoutes } from './athlete'
import { cycleRoutes } from './cycles'
import { rosterRoutes } from './roster'
import { RouteError, type Body, type Route } from './route'
import type { LiveStore } from './state'

export type UnhandledRequest = { route: string; body: Body }
export const workerRoutes: Record<string, Route> = { ...rosterRoutes, ...athleteRoutes, ...cycleRoutes, ...libraryTemplateRoutes }

// Review every new route against the release screens before adding a skip.
export const skippedRoutes: Readonly<Record<string, string>> = {
  '/api/activate-and-publish-coach-assignment-v1': 'Write or helper for the legacy assignment editor.',
  '/api/activate-and-publish-coach-scope-v1': 'Write or helper for the legacy assignment editor.',
  '/api/append-coach-program-template-week-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/append-coach-program-week-v1': 'Write or helper for the legacy assignment editor.',
  '/api/apply-builder-copy-v1': 'Write or helper for the legacy assignment editor.',
  '/api/apply-builder-copy-v2': 'Write or helper for the legacy assignment editor.',
  '/api/apply-builder-progression-v1': 'Write or helper for the legacy assignment editor.',
  '/api/apply-builder-progression-v2': 'Write or helper for the legacy assignment editor.',
  '/api/apply-builder-week-copy-v3': 'Write or helper for the legacy assignment editor.',
  '/api/apply-coach-program-percent-v1': 'Write or helper for the legacy assignment editor.',
  '/api/apply-coach-program-template-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/apply-coach-program-template-v2': 'Legacy program templates are outside the two-screen Library.',
  '/api/apply-coach-workout-template-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/apply-coach-workout-template-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/apply-coach-workout-template-v3': 'Legacy workout templates are outside the two-screen Library.',
  '/api/apply-coach-workout-template-v4': 'Legacy workout templates are outside the two-screen Library.',
  '/api/archive-coach-program-v1': 'Program archive controls exist only in the legacy Plans screen.',
  '/api/archive-coach-workout-template-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/author-calendar-day-v1': 'Write or helper for the legacy assignment editor.',
  '/api/bootstrap-owner-gym': 'The seeded coach already has a workspace.',
  '/api/coach-assignment-day-v4': 'Legacy assignment editor read outside the two-screen builder.',
  '/api/coach-assignment-day-v5': 'Legacy assignment editor read outside the two-screen builder.',
  '/api/coach-assignment-day-v7': 'Legacy assignment editor read outside the two-screen builder.',
  '/api/coach-assignment-detail-v4': 'Legacy assignment editor read outside the two-screen builder.',
  '/api/coach-cycle-draft-delete-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-draft-list-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-draft-read-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-draft-save-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-preview-detail-v2': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-preview-v2': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-publish-commit-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-publish-preview-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-template-create-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-template-delete-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-template-list-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-cycle-template-read-v1': 'The release selects Excel beta over this cycle transport.',
  '/api/coach-dashboard-assignments-page-v1': 'Legacy Plans fallback outside the two-screen shell.',
  '/api/coach-dashboard-roster-page-v1': 'The roster uses v4 with v3 as its fallback.',
  '/api/coach-excel-beta-preview-v1': 'Legacy Excel beta publication, superseded by next-cycle mode.',
  '/api/coach-excel-beta-publish-status-v1': 'Legacy Excel beta publication, superseded by next-cycle mode.',
  '/api/coach-excel-beta-publish-v1': 'Legacy Excel beta publication, superseded by next-cycle mode.',
  '/api/coach-program-template-day-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-day-v2': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-day-v3': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-detail-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-library-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-metadata-library-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-metadata-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-readiness-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-program-template-totals-v2': 'Legacy program templates are outside the two-screen Library.',
  '/api/coach-workout-template-day-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-day-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-day-v3': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-detail-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-detail-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-library-page-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workout-template-library-page-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/coach-workspace-v2': 'Legacy workspace replaced by the two-screen shell.',
  '/api/coach-workspace-v3': 'Legacy workspace replaced by the two-screen shell.',
  '/api/copy-coach-program-template-v3': 'Legacy program templates are outside the two-screen Library.',
  '/api/copy-coach-program-template-week-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/copy-coach-program-template-week-v2': 'Legacy program templates are outside the two-screen Library.',
  '/api/create-calendar-program-v1': 'Write or helper for the legacy assignment editor.',
  '/api/create-calendar-program-v2': 'Write or helper for the legacy assignment editor.',
  '/api/create-coach-program-template-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/create-coach-workout-template-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/create-program-skeleton': 'Write or helper for the legacy assignment editor.',
  '/api/ensure-coach-exercise-v1': 'Write or helper for the legacy assignment editor.',
  '/api/list-exercise-name-history-v1': 'Write or helper for the legacy assignment editor.',
  '/api/move-coach-program-day-v1': 'Write or helper for the legacy assignment editor.',
  '/api/move-coach-program-template-day-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/preview-builder-copy-v1': 'Write or helper for the legacy assignment editor.',
  '/api/preview-builder-copy-v2': 'Write or helper for the legacy assignment editor.',
  '/api/preview-builder-progression-v1': 'Write or helper for the legacy assignment editor.',
  '/api/preview-builder-progression-v2': 'Write or helper for the legacy assignment editor.',
  '/api/preview-builder-week-copy-v3': 'Write or helper for the legacy assignment editor.',
  '/api/preview-coach-program-percent-v1': 'Write or helper for the legacy assignment editor.',
  '/api/preview-coach-template-percent-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/publish-coach-scope-v1': 'Write or helper for the legacy assignment editor.',
  '/api/publish-program': 'Write or helper for the legacy assignment editor.',
  '/api/publish-ready-program-v1': 'Write or helper for the legacy assignment editor.',
  '/api/record-exercise-name-history-v1': 'Write or helper for the legacy assignment editor.',
  '/api/restore-coach-program-v1': 'Program archive controls exist only in the legacy Plans screen.',
  '/api/restore-coach-workout-template-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/save-coach-program-as-template-v1': 'Write or helper for the legacy assignment editor.',
  '/api/save-coach-program-as-template-v2': 'Write or helper for the legacy assignment editor.',
  '/api/save-coach-program-template-day-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/save-coach-program-template-day-v2': 'Legacy program templates are outside the two-screen Library.',
  '/api/save-coach-program-template-day-v3': 'Legacy program templates are outside the two-screen Library.',
  '/api/save-coach-workout-template-day-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/save-coach-workout-template-day-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/save-coach-workout-template-day-v3': 'Legacy workout templates are outside the two-screen Library.',
  '/api/save-program-day': 'Write or helper for the legacy assignment editor.',
  '/api/save-program-day-v2': 'Write or helper for the legacy assignment editor.',
  '/api/save-program-day-v3': 'Write or helper for the legacy assignment editor.',
  '/api/save-program-day-v4': 'Write or helper for the legacy assignment editor.',
  '/api/save-program-day-v5': 'Write or helper for the legacy assignment editor.',
  '/api/set-coach-program-exercise-tracking-v1': 'Write or helper for the legacy assignment editor.',
  '/api/set-coach-program-template-archived-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/set-coach-program-template-exercise-tracking-v1': 'Legacy program templates are outside the two-screen Library.',
  '/api/set-coach-workout-template-readiness-v1': 'Legacy workout templates are outside the two-screen Library.',
  '/api/set-coach-workout-template-readiness-v2': 'Legacy workout templates are outside the two-screen Library.',
  '/api/set-program-readiness-v1': 'Write or helper for the legacy assignment editor.',
  '/api/undo-builder-operation-v1': 'Write or helper for the legacy assignment editor.',
  '/api/undo-compact-programming-operation-v1': 'Write or helper for the legacy assignment editor.',
}

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
function replayError(route: string) {
  if (libraryTemplateOperationForPath(route)) return 'library_template_request_reused'
  if (route.startsWith('/api/coach-excel-beta-draft-')) return 'cycle_draft_request_reused'
  if (route === '/api/coach-excel-beta-publish-v2') return 'NEXT_CYCLE_REQUEST_REUSED'
  if (route === '/api/coach-cycle-running-update-v1') return 'RUNNING_UPDATE_REQUEST_REUSED'
  if (route === '/api/coach-restart-cycle-v1') return 'restart_request_reused'
  if (route === '/api/coach-workout-reset-v1') return 'workout_reset_stale'
  return 'request_id_drift'
}

export function handleWorker(store: LiveStore, request: Request, body: Body, unhandled: UnhandledRequest[]) {
  const route = new URL(request.url).pathname
  const handler = Object.hasOwn(workerRoutes, route) ? workerRoutes[route] : undefined
  if (!handler) {
    unhandled.push({ route, body })
    console.warn('[live-fake] unhandled route', route, body)
    return json({ code: 'local_fake_unhandled', route }, 501)
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.local$/.test(request.headers.get('authorization') ?? '')) {
    return json({ error: 'valid_bearer_required' }, 401)
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'content_type_must_be_json' }, 415)
  }
  const templateOperation = libraryTemplateOperationForPath(route)
  if (templateOperation && !isCoachLibraryTemplateInput(templateOperation, body)) return json({ error: 'invalid_request_body' }, 400)
  if (templateOperation && body.gym !== gymId) return json({ error: 'access_denied' }, 403)
  const key = handler.write && typeof body.request_id === 'string' ? `${templateOperation ? 'library-template' : route}:${body.request_id}` : null
  const signature = key ? canonical(body) : ''
  const current = store.read()
  const receipt = key ? current.receipts[key] : undefined
  if (receipt) {
    if (receipt.signature !== signature) return json({ error: replayError(route) }, 409)
    if (route === '/api/coach-erase-athlete-v1') return json({ state: 'erased', replayed: true })
    return json(receipt.value)
  }
  try {
    // Mutations are synchronous and commit once. A refused operation cannot partially edit the store.
    const snapshot = handler.write ? structuredClone(current) : current
    const value = handler.run(snapshot, body, request.headers)
    if (handler.write) {
      if (key) snapshot.receipts[key] = { signature, value: structuredClone(value) }
      store.write(snapshot)
    }
    return json(value)
  } catch (cause) {
    if (cause instanceof RouteError) return json(cause.body, cause.status)
    console.error('[live-fake] handler failed', route, cause)
    return json({ error: 'local_fake_handler_error' }, 500)
  }
}
