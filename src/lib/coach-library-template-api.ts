import {
  COACH_CYCLE_DRAFT_ERROR_MAX_BYTES, COACH_CYCLE_DRAFT_REQUEST_MAX_BYTES,
  coachCycleDraftResponseMaxBytes, isCoachCycleDraftSource, isCoachCycleDraftWeekday,
  readCoachCycleDraftJson, type CoachCycleDraftSource,
} from './coach-cycle-draft-api'

export const COACH_LIBRARY_TEMPLATE_PATHS = {
  save: '/api/coach-library-template-save-v1',
  read: '/api/coach-library-template-read-v1',
  list: '/api/coach-library-template-list-v1',
  delete: '/api/coach-library-template-delete-v1',
} as const
export type CoachLibraryTemplateOperation = keyof typeof COACH_LIBRARY_TEMPLATE_PATHS
export function libraryTemplateOperationForPath(path: string): CoachLibraryTemplateOperation | undefined {
  return (Object.keys(COACH_LIBRARY_TEMPLATE_PATHS) as CoachLibraryTemplateOperation[])
    .find(operation => COACH_LIBRARY_TEMPLATE_PATHS[operation] === path)
}
export type CoachLibraryTemplateReadInput = { gym: string; template: string }
export type CoachLibraryTemplateListInput = { gym: string; page_limit?: number }
export type CoachLibraryTemplateDeleteInput = CoachLibraryTemplateReadInput & { request_id: string; expected_revision: number }
export type CoachLibraryTemplateSaveInput = CoachLibraryTemplateDeleteInput & { name: string; source: CoachCycleDraftSource }
export type CoachLibraryTemplateInput = CoachLibraryTemplateSaveInput | CoachLibraryTemplateReadInput | CoachLibraryTemplateListInput | CoachLibraryTemplateDeleteInput

export type CoachLibraryTemplateSummary = {
  template_id: string; gym_id: string; owner_coach_id: string; name: string; revision: number
  weeks: number; days: string[]; updated_at: string; can_edit: boolean
}
export type CoachLibraryTemplateRecord = CoachLibraryTemplateSummary & { source: CoachCycleDraftSource; source_hash: string }
export type CoachLibraryTemplateSaveReceipt = Pick<CoachLibraryTemplateRecord, 'template_id' | 'gym_id' | 'name' | 'revision' | 'updated_at' | 'source_hash'> & { deleted: false }
export type CoachLibraryTemplateDeleteReceipt = Pick<CoachLibraryTemplateRecord, 'template_id' | 'gym_id' | 'revision'> & { deleted: true }
type Result = CoachLibraryTemplateSummary[] | CoachLibraryTemplateRecord | CoachLibraryTemplateSaveReceipt | CoachLibraryTemplateDeleteReceipt

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
const uuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)
const integer = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max
const trimName = (name: string) => name.replace(/^ +| +$/g, '')
const validName = (v: unknown): v is string => typeof v === 'string' && integer([...trimName(v)].length, 1, 120)
const sourceHash = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const timestamp = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))

export function isCoachLibraryTemplateInput(operation: CoachLibraryTemplateOperation, v: unknown): v is CoachLibraryTemplateInput {
  if (!object(v) || !uuid(v.gym)) return false
  if (operation === 'list') return exact(v, ['gym']) || exact(v, ['gym', 'page_limit']) && integer(v.page_limit, 1, 200)
  if (!uuid(v.template)) return false
  if (operation === 'read') return exact(v, ['gym', 'template'])
  return exact(v, ['gym', 'template', 'request_id', 'expected_revision', ...(operation === 'save' ? ['name', 'source'] : [])])
    && uuid(v.request_id) && integer(v.expected_revision, operation === 'save' ? 0 : 1, Number.MAX_SAFE_INTEGER - 1)
    && (operation !== 'save' || validName(v.name) && isCoachCycleDraftSource(v.source))
}

const identityKeys = ['template_id', 'gym_id', 'revision']
const summaryKeys = [...identityKeys, 'name', 'updated_at', 'owner_coach_id', 'weeks', 'days', 'can_edit']
function summary(v: Record<string, unknown>, gym: string) {
  return uuid(v.template_id) && v.gym_id === gym && integer(v.revision, 1)
    && validName(v.name) && v.name === trimName(v.name) && timestamp(v.updated_at)
    && uuid(v.owner_coach_id) && typeof v.can_edit === 'boolean' && integer(v.weeks, 1, 16)
    && Array.isArray(v.days) && integer(v.days.length, 1, 7) && new Set(v.days).size === v.days.length
    && v.days.every(isCoachCycleDraftWeekday)
}
export function isCoachLibraryTemplateResult(operation: CoachLibraryTemplateOperation, v: unknown, input: CoachLibraryTemplateInput): v is Result {
  if (operation === 'list') {
    const { page_limit = 100 } = input as CoachLibraryTemplateListInput
    return Array.isArray(v) && v.length <= page_limit && v.every(item => object(item) && exact(item, summaryKeys) && summary(item, input.gym))
      && new Set(v.map(item => item.template_id)).size === v.length
  }
  if (!object(v) || !('template' in input) || v.template_id !== input.template || v.gym_id !== input.gym) return false
  if (operation === 'read') return exact(v, [...summaryKeys, 'source', 'source_hash']) && summary(v, input.gym)
    && isCoachCycleDraftSource(v.source) && sourceHash(v.source_hash) && v.weeks === v.source.intake.weeks
    && JSON.stringify(v.days) === JSON.stringify(v.source.intake.days)
  if (!('expected_revision' in input) || v.revision !== input.expected_revision + 1) return false
  if (operation === 'delete') return exact(v, [...identityKeys, 'deleted']) && v.deleted === true
  return 'name' in input && exact(v, [...identityKeys, 'name', 'source_hash', 'updated_at', 'deleted'])
    && v.name === trimName(input.name) && v.deleted === false && sourceHash(v.source_hash) && timestamp(v.updated_at)
}

export const libraryTemplateRequestMaxBytes = (operation: CoachLibraryTemplateOperation) =>
  operation === 'save' ? COACH_CYCLE_DRAFT_REQUEST_MAX_BYTES : 2048
export const libraryTemplateResponseMaxBytes = (operation: CoachLibraryTemplateOperation) =>
  operation === 'list' ? 256 * 1024 : coachCycleDraftResponseMaxBytes(operation)

const conflictCodes = {
  library_template_revision_conflict: 'revision_conflict',
  library_template_request_reused: 'request_reused',
  library_template_deleted: 'deleted',
  library_template_limit: 'limit',
  serialization_retry: 'retryable',
} as const
const messages = {
  unavailable: 'The Library is unavailable.',
  session_expired: 'Sign in again to use the Library.',
  access_denied: 'You no longer have access to this Library.',
  not_found: 'This template could not be found.',
  revision_conflict: 'This template changed. Reopen it before editing again.',
  request_reused: 'This request was already used for another change.',
  deleted: 'This template was deleted.',
  limit: 'This Library has 200 templates. Delete one before creating another.',
  retryable: 'Try again in a moment.',
  invalid: 'Check the template name and sheet and try again.',
  network: 'The Library request could not be completed.',
}
export class CoachLibraryTemplateError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code])
    this.name = 'CoachLibraryTemplateError'
  }
}

export function createCoachLibraryTemplateApi(options: {
  baseUrl?: string; getAccessToken(): Promise<string | null>; onSessionExpired?(token: string | null): void; request?: typeof fetch
}) {
  const base = options.baseUrl?.replace(/\/$/, '') ?? ''
  if (base) {
    let url: URL
    try { url = new URL(base) } catch { throw new CoachLibraryTemplateError('invalid') }
    if (url.protocol !== 'https:' || url.origin !== base) throw new CoachLibraryTemplateError('invalid')
  }

  async function post(operation: CoachLibraryTemplateOperation, input: CoachLibraryTemplateInput): Promise<Result> {
    let body: string, snapshot: unknown
    try { body = JSON.stringify(input); snapshot = JSON.parse(body) } catch { throw new CoachLibraryTemplateError('invalid') }
    if (!isCoachLibraryTemplateInput(operation, snapshot) || new TextEncoder().encode(body).byteLength > libraryTemplateRequestMaxBytes(operation)) throw new CoachLibraryTemplateError('invalid')
    const token = await options.getAccessToken()
    if (!token) { options.onSessionExpired?.(null); throw new CoachLibraryTemplateError('session_expired') }
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || token.length > 8192) throw new CoachLibraryTemplateError('session_expired')

    let response: Response
    try {
      response = await (options.request ?? fetch)(`${base}${COACH_LIBRARY_TEMPLATE_PATHS[operation]}`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        credentials: 'omit', cache: 'no-store', redirect: 'error', body,
      })
    } catch { throw new CoachLibraryTemplateError('network') }
    if (response.status === 401) {
      await response.body?.cancel()
      options.onSessionExpired?.(token)
      throw new CoachLibraryTemplateError('session_expired')
    }
    let value: unknown
    try { value = await readCoachCycleDraftJson(response, response.ok ? libraryTemplateResponseMaxBytes(operation) : COACH_CYCLE_DRAFT_ERROR_MAX_BYTES) }
    catch { throw new CoachLibraryTemplateError('network') }
    if (!response.ok) {
      const error = object(value) && exact(value, ['error']) ? value.error : null
      if (response.status === 403) throw new CoachLibraryTemplateError('access_denied')
      if (response.status === 404 && error === 'not_found') throw new CoachLibraryTemplateError('not_found')
      if (response.status === 409 && typeof error === 'string' && Object.hasOwn(conflictCodes, error)) {
        throw new CoachLibraryTemplateError(conflictCodes[error as keyof typeof conflictCodes])
      }
      if (response.status === 429) throw new CoachLibraryTemplateError('retryable')
      throw new CoachLibraryTemplateError(response.status === 503 ? 'unavailable' : response.status >= 500 ? 'network' : 'invalid')
    }
    if (!isCoachLibraryTemplateResult(operation, value, snapshot)) throw new CoachLibraryTemplateError('network')
    return value
  }
  return {
    save: async (input: CoachLibraryTemplateSaveInput) => await post('save', input) as CoachLibraryTemplateSaveReceipt,
    read: async (input: CoachLibraryTemplateReadInput) => await post('read', input) as CoachLibraryTemplateRecord,
    list: async (input: CoachLibraryTemplateListInput) => await post('list', input) as CoachLibraryTemplateSummary[],
    delete: async (input: CoachLibraryTemplateDeleteInput) => await post('delete', input) as CoachLibraryTemplateDeleteReceipt,
  }
}
export type CoachLibraryTemplateApi = ReturnType<typeof createCoachLibraryTemplateApi>
