// Shared execution receipt validation for Excel beta publication.
import { isCoachExcelPreviewSummary, type CoachExcelPreviewSummary } from './coach-excel-preview-api'
type CoachExcelPublishOperation = 'publish' | 'status'
export type CoachExcelPublishInput = { request_id: string; gym: string; athlete: string; draft: string; expected_revision: number; expected_review_hash: string }
export type CoachExcelPublishStatusInput = { gym: string; athlete: string; request_id: string }
export type CoachExcelPublishReceipt = {
  contract: 'coach-excel-publish/1'; contract_version: 1; request_id: string; request_hash: string; draft_id: string; draft_revision: number
  source_hash: string; review_hash: string; calendar_version: 2; schedule_contract: 'coach-cycle-exact-start/1'; compiler_version: 'coach-cycle-sql/2'
  projection_version: 'coach-cycle-detail/3'; compiled_hash: string; coverage_hash: string; projection_hash: string
  program_id: string; assignment_id: string; builder_version: number; immutable_revision_id: string; immutable_revision_number: 1
  immutable_revision_hash: string; release_id: string; destination_hash_at_commit: string
  fanout: { contract: 'coach-excel-fanout/1'; local_only: true; publication_authorized: false; program_id: string; assignment_id: string; revision_id: string
    release_id: string; revision_hash: string; graph_hash: string; graph_counts: Record<string, number>; release_day_count: number; workout_instance_count: number; delivery_receipt_count: number }
  history: { calendar_marker: Record<string, unknown>; revision: Record<string, unknown>; release: Record<string, unknown>; instance_hash: string; receipt_ids: string[]; receipt_hash: string; feed_id: string; outbox_id: string }
  active_assignment_policy: 'refuse-active/1'; fresh_only: true; local_only: true; publication_authorized: false
  internal_execution: { contract: 'coach-excel-publication/1'; request_id: string; review_hash: string; request_hash: string; result_hash: string }
}
export type CoachExcelPublishStatus = { contract: 'coach-excel-publish-status/1'; request_id: string; local_only: true; publication_authorized: false }
  & ({ status: 'not_found'; receipt: null } | { status: 'committed'; receipt: CoachExcelPublishReceipt })
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> => object(v) && Object.keys(v).length === keys.length && keys.every(key => Object.hasOwn(v, key))
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v) && v !== '00000000-0000-0000-0000-000000000000'
const hash = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const integer = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number => Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max
const timestamp = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))
export function isCoachExcelPublishInput(operation: CoachExcelPublishOperation, v: unknown): v is CoachExcelPublishInput | CoachExcelPublishStatusInput {
  return (operation === 'publish' || operation === 'status') && exact(v, ['gym','athlete','request_id', ...(operation === 'publish' ? ['draft','expected_revision','expected_review_hash'] : [])])
    && [v.gym,v.athlete,v.request_id].every(uuid) && (operation === 'status' || uuid(v.draft) && integer(v.expected_revision, 1) && hash(v.expected_review_hash))
}
const receiptKeys = ['contract','contract_version','request_id','request_hash','draft_id','draft_revision','source_hash','review_hash','calendar_version','schedule_contract','compiler_version','projection_version','compiled_hash','coverage_hash','projection_hash','program_id','assignment_id','builder_version','immutable_revision_id','immutable_revision_number','immutable_revision_hash','release_id','destination_hash_at_commit','fanout','history','active_assignment_policy','fresh_only','local_only','publication_authorized','internal_execution']
function receipt(v: unknown, scope: CoachExcelPublishStatusInput): v is CoachExcelPublishReceipt {
  if (!exact(v, receiptKeys) || v.contract !== 'coach-excel-publish/1' || v.contract_version !== 1 || v.request_id !== scope.request_id
    || v.calendar_version !== 2 || v.schedule_contract !== 'coach-cycle-exact-start/1' || v.compiler_version !== 'coach-cycle-sql/2' || v.projection_version !== 'coach-cycle-detail/3'
    || ![v.request_id,v.draft_id,v.program_id,v.assignment_id,v.immutable_revision_id,v.release_id].every(uuid)
    || ![v.request_hash,v.source_hash,v.review_hash,v.compiled_hash,v.coverage_hash,v.projection_hash,v.immutable_revision_hash,v.destination_hash_at_commit].every(hash)
    || !integer(v.draft_revision, 1) || !integer(v.builder_version, 0) || v.immutable_revision_number !== 1
    || v.active_assignment_policy !== 'refuse-active/1' || v.fresh_only !== true || v.local_only !== true || v.publication_authorized !== false) return false
  const i = v.internal_execution, f = v.fanout, h = v.history
  if (!exact(i, ['contract','request_id','review_hash','request_hash','result_hash']) || i.contract !== 'coach-excel-publication/1' || i.request_id !== v.request_id || i.review_hash !== v.review_hash || ![i.request_hash,i.result_hash].every(hash)
    || !exact(f, ['contract','local_only','publication_authorized','program_id','assignment_id','revision_id','release_id','revision_hash','graph_hash','graph_counts','release_day_count','workout_instance_count','delivery_receipt_count'])
    || f.contract !== 'coach-excel-fanout/1' || f.local_only !== true || f.publication_authorized !== false || f.program_id !== v.program_id || f.assignment_id !== v.assignment_id
    || f.revision_id !== v.immutable_revision_id || f.release_id !== v.release_id || f.revision_hash !== v.immutable_revision_hash || !hash(f.graph_hash)
    || !exact(f.graph_counts, ['revision_blocks','revision_weeks','revision_days','revision_movement_groups','revision_exercise_rows','revision_set_groups'])
    || !Object.values(f.graph_counts).every(n => integer(n, 0, 768)) || f.graph_counts.revision_blocks !== 1 || !integer(f.graph_counts.revision_weeks, 1, 12)
    || !integer(f.release_day_count, 1, 32) || f.graph_counts.revision_days !== f.release_day_count || !integer(f.workout_instance_count, 1, f.release_day_count)
    || !integer(f.delivery_receipt_count, 0) || !integer(f.graph_counts.revision_exercise_rows, 1, 192)
    || !exact(h, ['calendar_marker','revision','release','instance_hash','receipt_ids','receipt_hash','feed_id','outbox_id'])
    || ![h.instance_hash,h.receipt_hash].every(hash) || ![h.feed_id,h.outbox_id].every(uuid) || !Array.isArray(h.receipt_ids)
    || h.receipt_ids.length !== f.delivery_receipt_count || !h.receipt_ids.every(uuid) || new Set(h.receipt_ids).size !== h.receipt_ids.length) return false
  // These are the frozen rows returned by the reviewed SQL, not arbitrary JSON.
  const m = h.calendar_marker, r = h.revision, l = h.release
  return exact(m, ['gym_id','athlete_id','program_id','calendar_version','schedule_contract']) && m.gym_id === scope.gym && m.athlete_id === scope.athlete && m.program_id === v.program_id && m.calendar_version === 2 && m.schedule_contract === v.schedule_contract
    && exact(r, ['id','gym_id','assignment_id','revision_number','status','program_name','cycle_label','default_unit','plate_increment','start_on','end_on','schema_major','schema_minor','minimum_client_build','required_features','content_hash','created_by_coach_id','created_at','published_by_coach_id','published_at','sync_cursor'])
    && r.id === v.immutable_revision_id && r.gym_id === scope.gym && r.assignment_id === v.assignment_id && r.revision_number === 1 && r.status === 'published'
    && r.content_hash === `\\x${v.immutable_revision_hash}` && [r.created_by_coach_id,r.published_by_coach_id].every(uuid) && timestamp(r.created_at) && timestamp(r.published_at)
    && typeof r.program_name === 'string' && r.program_name.length > 0 && (r.cycle_label === null || typeof r.cycle_label === 'string') && ['kg','lb'].includes(String(r.default_unit))
    && typeof r.plate_increment === 'number' && r.plate_increment > 0 && typeof r.start_on === 'string' && typeof r.end_on === 'string'
    && integer(r.schema_major, 1) && integer(r.schema_minor, 0) && (r.minimum_client_build === null || integer(r.minimum_client_build, 1))
    && Array.isArray(r.required_features) && r.required_features.every(feature => typeof feature === 'string') && integer(r.sync_cursor, 1)
    && exact(l, ['id','gym_id','athlete_id','assignment_id','revision_id','supersedes_release_id','release_sequence','effective_from_logical_day_id','effective_position_ordinal','published_by_coach_id','published_at','sync_cursor','release_scope_kind','visible_day_ids'])
    && l.id === v.release_id && l.gym_id === scope.gym && l.athlete_id === scope.athlete && l.assignment_id === v.assignment_id && l.revision_id === v.immutable_revision_id
    && l.supersedes_release_id === null && l.release_sequence === 1 && uuid(l.effective_from_logical_day_id) && integer(l.effective_position_ordinal, 1)
    && uuid(l.published_by_coach_id) && l.published_by_coach_id === r.published_by_coach_id && timestamp(l.published_at) && integer(l.sync_cursor, 1) && l.release_scope_kind === 'program'
    && Array.isArray(l.visible_day_ids) && l.visible_day_ids.length === f.release_day_count && l.visible_day_ids.every(uuid) && new Set(l.visible_day_ids).size === l.visible_day_ids.length
}
export function isCoachExcelPublishReceipt(v: unknown, input: CoachExcelPublishInput, reviewed?: CoachExcelPreviewSummary): v is CoachExcelPublishReceipt {
  if (!isCoachExcelPublishInput('publish', input) || !receipt(v, input) || v.draft_id !== input.draft || v.draft_revision !== input.expected_revision || v.review_hash !== input.expected_review_hash) return false
  return !reviewed || isCoachExcelPreviewSummary(reviewed, { ...input, page_index: 0, expected_review_hash: input.expected_review_hash }) && reviewed.expected_current_assignment === null
    && v.source_hash === reviewed.source_hash && v.compiled_hash === reviewed.compiled_hash && v.coverage_hash === reviewed.coverage_hash && v.projection_hash === reviewed.projection_hash
}
