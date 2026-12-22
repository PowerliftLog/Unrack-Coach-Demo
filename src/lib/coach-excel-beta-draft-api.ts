// Default-off beta draft adapter. SQL validates enrollment; source/results stay /1.
import {
  CoachCycleDraftError, isCoachCycleDraftInput, isCoachCycleDraftResult, readCoachCycleDraftJson,
  coachCycleDraftResponseMaxBytes, COACH_CYCLE_DRAFT_REQUEST_MAX_BYTES, COACH_CYCLE_DRAFT_ERROR_MAX_BYTES,
  type CoachCycleDraftOperation, type CoachCycleDraftInput, type CoachCycleDraftResult,
  type CoachCycleDraftSaveInput, type CoachCycleDraftSaveReceipt, type CoachCycleDraftReadInput,
  type CoachCycleDraftRecord, type CoachCycleDraftListInput, type CoachCycleDraftSummary,
  type CoachCycleDraftDeleteInput, type CoachCycleDraftDeleteReceipt,
} from './coach-cycle-draft-api'
export const COACH_EXCEL_BETA_DRAFT_PATHS = {
  save: '/api/coach-excel-beta-draft-save-v1', read: '/api/coach-excel-beta-draft-read-v1',
  list: '/api/coach-excel-beta-draft-list-v1', delete: '/api/coach-excel-beta-draft-delete-v1',
} as const
export type CoachExcelBetaDraftInput = CoachCycleDraftInput & { expected_gate_epoch: number }
export type CoachExcelBetaDraftSaveInput = CoachCycleDraftSaveInput & { expected_gate_epoch: number }
export type CoachExcelBetaDraftReadInput = CoachCycleDraftReadInput & { expected_gate_epoch: number }
export type CoachExcelBetaDraftListInput = CoachCycleDraftListInput & { expected_gate_epoch: number }
export type CoachExcelBetaDraftDeleteInput = CoachCycleDraftDeleteInput & { expected_gate_epoch: number }
export function isCoachExcelBetaDraftInput(operation: CoachCycleDraftOperation, value: unknown): value is CoachExcelBetaDraftInput {
  return object(value) && Number.isSafeInteger(value.expected_gate_epoch) && Number(value.expected_gate_epoch) > 0 && isCoachCycleDraftInput(operation, withoutGate(value))
}
export function withoutGate(value: Record<string, unknown>): Record<string, unknown> {
  const { expected_gate_epoch: _epoch, ...input } = value; return input
}
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const exact = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
export function createCoachExcelBetaDraftApi(options: { baseUrl?: string; expectedGateEpoch?: number; getAccessToken(): Promise<string | null>; onSessionExpired?(token: string | null): void; request?: typeof fetch }) {
  const base = options.baseUrl?.replace(/\/$/, '') ?? ''
  if (base) {
    let url: URL
    try { url = new URL(base) } catch { throw new CoachCycleDraftError('invalid') }
    if (url.protocol !== 'https:' || url.origin !== base || url.username || url.password) throw new CoachCycleDraftError('invalid')
  }
  async function post(operation: CoachCycleDraftOperation, input: CoachCycleDraftInput | CoachExcelBetaDraftInput): Promise<CoachCycleDraftResult> {
    let snapshot: unknown, body: string
    try {
      body = JSON.stringify(input); snapshot = JSON.parse(body)
      if (options.expectedGateEpoch !== undefined && object(snapshot)) {
        if (Object.hasOwn(snapshot, 'expected_gate_epoch') && snapshot.expected_gate_epoch !== options.expectedGateEpoch) throw new Error()
        snapshot.expected_gate_epoch = options.expectedGateEpoch
        body = JSON.stringify(snapshot)
      }
    } catch { throw new CoachCycleDraftError('invalid') }
    if (!isCoachExcelBetaDraftInput(operation, snapshot) || new TextEncoder().encode(body).byteLength > (operation === 'save' ? COACH_CYCLE_DRAFT_REQUEST_MAX_BYTES : 2048)) throw new CoachCycleDraftError('invalid')
    const token = await options.getAccessToken()
    if (!token) { options.onSessionExpired?.(null); throw new CoachCycleDraftError('session_expired') }
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || token.length > 8192) throw new CoachCycleDraftError('session_expired')
    let response: Response
    try { response = await (options.request ?? fetch)(`${base}${COACH_EXCEL_BETA_DRAFT_PATHS[operation]}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, credentials: 'omit', cache: 'no-store', redirect: 'error', body }) }
    catch { throw new CoachCycleDraftError('network') }
    if (response.status === 401) { await response.body?.cancel(); options.onSessionExpired?.(token); throw new CoachCycleDraftError('session_expired') }
    let value: unknown
    try { value = await readCoachCycleDraftJson(response, response.ok ? coachCycleDraftResponseMaxBytes(operation) : COACH_CYCLE_DRAFT_ERROR_MAX_BYTES) } catch { throw new CoachCycleDraftError('network') }
    if (!response.ok) {
      const error = object(value) && exact(value, ['error']) ? value.error : null
      if (response.status === 403) throw new CoachCycleDraftError('access_denied')
      if (response.status === 404 && error === 'not_found') throw new CoachCycleDraftError('not_found')
      if (response.status === 409 && error === 'cycle_draft_revision_conflict') throw new CoachCycleDraftError('revision_conflict')
      if (response.status === 409 && error === 'cycle_draft_request_reused') throw new CoachCycleDraftError('request_reused')
      if (response.status === 409 && error === 'cycle_draft_deleted') throw new CoachCycleDraftError('deleted')
      if (response.status === 409 && error === 'serialization_retry') throw new CoachCycleDraftError('retryable')
      throw new CoachCycleDraftError(response.status === 503 ? 'unavailable' : response.status >= 500 ? 'network' : 'invalid')
    }
    if (!isCoachCycleDraftResult(operation, value, withoutGate(snapshot as Record<string, unknown>) as CoachCycleDraftInput)) throw new CoachCycleDraftError('network')
    return value
  }
  return {
    save: async (input: CoachCycleDraftSaveInput | CoachExcelBetaDraftSaveInput) => await post('save', input) as CoachCycleDraftSaveReceipt,
    read: async (input: CoachCycleDraftReadInput | CoachExcelBetaDraftReadInput) => await post('read', input) as CoachCycleDraftRecord,
    list: async (input: CoachCycleDraftListInput | CoachExcelBetaDraftListInput) => await post('list', input) as CoachCycleDraftSummary[],
    delete: async (input: CoachCycleDraftDeleteInput | CoachExcelBetaDraftDeleteInput) => await post('delete', input) as CoachCycleDraftDeleteReceipt,
  }
}
