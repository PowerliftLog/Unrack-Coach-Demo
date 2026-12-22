import { isCoachCycleRestartInput, type CoachCycleRestartInput } from '../../lib/coach-restart-cycle-contract'
import { canonical } from '../../lib/coach-excel-beta-contract'
import { COACH_EXCEL_BETA_DRAFT_PATHS, isCoachExcelBetaDraftInput } from '../../lib/coach-excel-beta-draft-api'
import { isCoachCycleDraftSource, type CoachCycleDraftOperation, type CoachCycleDraftRecord } from '../../lib/coach-cycle-draft-api'
import {
  COACH_EXCEL_NEXT_CYCLE_PATHS, COACH_EXCEL_NEXT_CYCLE_CELL_ACCEPT, isCoachExcelNextCycleInput,
  type CoachExcelNextCycleOperation, type CoachExcelNextCyclePreviewSummary, type CoachExcelNextCyclePreviewInput,
  type CoachExcelNextCyclePublishInput, type CoachExcelNextCyclePublishResult, type CoachExcelNextCycleStatusInput,
  type CoachExcelNextCycleCancelInput, type CoachCycleRunningStateInput, type CoachCycleRunningUpdateInput, type CoachCycleRunningDay,
} from '../../lib/coach-excel-next-cycle-api'
import type { WorkoutResetTarget } from '../../lib/coach-workout-reset-api'
import { weekdays } from '../../lib/coach-sheet-layout'
import type { Athlete, State, Workout } from './model'
import { athleteRoute, expectVersion, fail, RouteError, type Route } from './route'
import { coachAccount, draftRecord, fixtureId, gymId, hashToken, isoNow, makeProgram, offsetDate, uuid } from './seed'
import { compileWorksheet, worksheetIssueCell } from './worksheet'

const phoenixDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit' })
const isDone = (workout: Workout) => workout.state === 'completed' || workout.state === 'skipped'
const dayKey = (row: Workout): CoachCycleRunningDay => [row.week_ordinal, row.day_ordinal]
const remaining = (athlete: Athlete) => (athlete.running?.workouts ?? []).filter(row => !isDone(row))
  .map(row => ({ instance_id: row.workout_instance_id, label: `Week ${row.week_ordinal} · ${row.title}`, scheduled_on: row.scheduled_date }))
const summary = ({ source: _source, ...rest }: CoachCycleDraftRecord) => rest

function getDraft(athlete: Athlete, id: string) {
  const draft = Object.hasOwn(athlete.drafts, id) && athlete.drafts[id]
  if (!draft) fail(404, 'not_found')
  return draft
}

export function cancelQueue(state: State, athlete: Athlete, reason: 'coach_cancelled' | 'replaced' | 'athlete_erasure' | 'athlete_disconnected' | 'draft_deleted' | 'membership_revoked') {
  if (!athlete.queued) return
  const queued = state.publications[athlete.queued]
  queued.result = { ...queued.result, status: 'cancelled', remaining: 0 }
  queued.lastError = { reason, terminal: true }
  athlete.queued = null
}

function draftRoute(operation: CoachCycleDraftOperation) {
  return athleteRoute((athlete, input, state) => {
    if (!isCoachExcelBetaDraftInput(operation, input)) fail(400, 'invalid_request_body')
    if (input.expected_gate_epoch !== 1) fail(403, 'access_denied')
    if ('page_limit' in input) return Object.values(athlete.drafts)
      .sort((one, two) => two.updated_at.localeCompare(one.updated_at))
      .slice(0, input.page_limit).map(summary)
    if (!('expected_revision' in input)) return getDraft(athlete, input.draft)
    if (athlete.deletedDrafts.includes(input.draft)) fail(409, 'cycle_draft_deleted')
    const prior = athlete.drafts[input.draft]
    expectVersion(prior?.revision ?? 0, input.expected_revision, 'cycle_draft_revision_conflict')
    const revision = input.expected_revision + 1
    if ('source' in input) {
      if (!isCoachCycleDraftSource(input.source) || input.source.intake.client !== athlete.id) fail(422, 'invalid_request_body')
      const next = draftRecord(athlete.id, input.draft, input.source, revision)
      athlete.drafts[input.draft] = next
      return { ...summary(next), deleted: false }
    }
    delete athlete.drafts[input.draft]
    athlete.deletedDrafts.push(input.draft)
    if (athlete.queued && state.publications[athlete.queued].program.draft === input.draft) cancelQueue(state, athlete, 'draft_deleted')
    return { gym_id: gymId, athlete_id: athlete.id, draft_id: input.draft, revision, deleted: true, publishable: false }
  }, operation === 'save' || operation === 'delete')
}

function preview(athlete: Athlete, state: State, input: CoachExcelNextCyclePreviewInput, headers: Headers) {
  const draft = getDraft(athlete, input.draft)
  expectVersion(draft.revision, input.expected_revision, 'excel_preview_revision_stale')
  const { name, unit, start, weeks } = draft.source.intake
  const compiled = compileWorksheet(draft.source)
  if (!compiled) {
    const cell = headers.get('accept') === COACH_EXCEL_NEXT_CYCLE_CELL_ACCEPT ? worksheetIssueCell(draft.source) : undefined
    throw new RouteError(422, { error: 'excel_next_cycle_blocked', reason: 'cycle_publish_prescription_invalid', ...(cell && { cell }) })
  }
  const { items, schedule, totals } = compiled
  const queue = athlete.queued ? state.publications[athlete.queued].result : null
  const expected_queue_version = queue?.queue_version ?? 0
  const expected_pending_id = queue?.queue_id ?? null
  const expected_current_assignment = athlete.running?.assignment ?? null
  const assignment_hash = hashToken(`${expected_current_assignment}:${athlete.resetVersion}`)
  const execution_review_hash = hashToken(`${draft.source_hash}:${draft.revision}:${assignment_hash}`)
  const review_hash = hashToken(`${execution_review_hash}:${expected_pending_id}:${expected_queue_version}:${athlete.pairingEpoch}`)
  if (input.expected_review_hash !== null) expectVersion(review_hash, input.expected_review_hash, 'NEXT_CYCLE_REVIEW_STALE')
  const detail_page_count = Math.ceil(items.length / 4)
  if (input.page_index >= detail_page_count) fail(422, 'excel_next_cycle_blocked', 'excel_preview_page_invalid')
  const authorization = {
    contract: 'coach-excel-beta-gate/1' as const, gate_epoch: 1, expires_at: '2099-01-01T00:00:00Z',
    authority: { subject: coachAccount.subject, coach: coachAccount.id,
      membership: athlete.membership, epoch: athlete.pairingEpoch, coach_membership: fixtureId(4),
      coach_membership_updated_at: '2025-01-01T00:00:00Z', coach_roster: null },
  }
  const result: CoachExcelNextCyclePreviewSummary = {
    contract: 'coach-excel-preview/3', contract_version: 3, owner_subject: coachAccount.subject,
    coach_id: coachAccount.id, gym_id: gymId, athlete_id: athlete.id, athlete_membership_id: athlete.membership,
    pairing_epoch: athlete.pairingEpoch, authority_hash: hashToken(athlete.pairingEpoch), draft_id: draft.draft_id,
    source_hash: draft.source_hash, draft_revision: draft.revision, compiler_version: 'coach-cycle-sql/2',
    calendar_version: 2, schedule_contract: 'coach-cycle-exact-start/1', compiled_hash: draft.source_hash,
    coverage_hash: draft.source_hash, projection_version: 'coach-cycle-detail/3', projection_hash: draft.source_hash,
    name: name.trim(), unit, start_on: start, end_on: offsetDate(start, weeks * 7 - 1), week_count: weeks, schedule, totals,
    detail_item_count: items.length, detail_page_count, expected_current_assignment, assignment_hash,
    local_only: false, publication_authorized: true, publishable: totals.exercises > 0, review_hash, execution_review_hash,
    active_assignment_policy: 'finish-current/1', fresh_only: false, expected_queue_version, expected_pending_id, authorization,
  }
  return {
    contract: 'coach-excel-preview-page/3', summary: result, page_index: input.page_index,
    items: items.slice(input.page_index * 4, (input.page_index + 1) * 4),
    authorization, local_only: false, publication_authorized: true, publishable: result.publishable,
  }
}

function publish(athlete: Athlete, input: CoachExcelNextCyclePublishInput, state: State, headers: Headers) {
  const reviewed = preview(athlete, state, { ...input, page_index: 0 }, headers).summary
  if (!reviewed.publishable || reviewed.expected_queue_version !== input.expected_queue_version) fail(409, 'NEXT_CYCLE_REVIEW_STALE')
  const draft = getDraft(athlete, input.draft)
  if (input.restart_assignment) {
    if (input.expected_queue_version !== 0 || athlete.running?.assignment !== input.restart_assignment) {
      fail(409, 'NEXT_CYCLE_QUEUE_VERSION_STALE')
    }
    if (athlete.running.draft !== input.draft || athlete.running.revision !== input.expected_revision) fail(409, 'NEXT_CYCLE_REVIEW_STALE')
    if (athlete.running.workouts.some(row => row.state === 'in_progress')) fail(409, 'RESTART_WORKOUT_IN_PROGRESS')
  }
  const program = makeProgram(draft)
  const remainingCount = remaining(athlete).length
  const queued = Boolean(input.restart_assignment) || remainingCount > 0
  const closed = Boolean(athlete.running && !queued)
  const receipt: CoachExcelNextCyclePublishResult = {
    contract: 'coach-excel-publish/3', request_id: input.request_id, status: queued ? 'pending' : 'activated',
    queue_id: uuid(), queue_version: 1 + Math.max(0, ...Object.values(state.publications)
      .filter(publication => publication.athlete === athlete.id).map(publication => publication.result.queue_version)), assignment_id: program.assignment,
    revision_id: program.revisionId, remaining: remainingCount, closed_predecessor: closed,
  }
  cancelQueue(state, athlete, 'replaced')
  state.publications[input.request_id] = { result: receipt, athlete: athlete.id, program,
    predecessor: athlete.running?.assignment ?? null, restartOnly: Boolean(input.restart_assignment),
    sourceHash: reviewed.source_hash, contentHash: reviewed.compiled_hash, lastError: null, activatedAt: queued ? null : program.publishedAt }
  if (queued) athlete.queued = input.request_id
  else {
    if (athlete.running) athlete.history.push(athlete.running)
    athlete.running = program
    athlete.resetVersion++
  }
  state.generation++
  return receipt
}

function runningState(athlete: Athlete, input: CoachCycleRunningStateInput) {
  const program = athlete.running
  const contract = 'coach-cycle-running-state/1'
  const draft = program && athlete.drafts[program.draft]
  if (!program || !draft || (input.draft !== null && input.draft !== program.draft)) return { contract, linked: false, draft_id: input.draft }
  const logged = program.workouts.filter(row => row.state !== 'not_started')
  const done = logged.map(row => ({ week: row.week_ordinal, weekday: row.day_ordinal, state: row.state,
    performed_at: row.performedAt, earlier_version: isDone(row) && row.earlierVersion }))
  const opened = program.workouts.filter(row => row.openedAt && row.state === 'not_started')
    .map(row => ({ week: row.week_ordinal, weekday: row.day_ordinal, opened_at: row.openedAt }))
  const weeks_done = new Set(logged.filter(isDone)
    .filter(row => program.workouts.every(other => other.week_ordinal !== row.week_ordinal || isDone(other)))
    .map(row => row.week_ordinal)).size
  const workouts_done = logged.filter(isDone).length
  return {
    contract, linked: true, draft_id: program.draft, draft_revision: draft.revision, published_draft_revision: program.revision,
    assignment_id: program.assignment, program_id: program.id, program_name: program.source.intake.name,
    start_on: program.restartOn ?? program.source.intake.start, done, opened, checked_at: isoNow(),
    progress: { weeks: program.source.intake.weeks, weeks_done, workouts: program.workouts.length,
      workouts_done, workouts_left: program.workouts.length - workouts_done },
  }
}

function runningUpdate(athlete: Athlete, input: CoachCycleRunningUpdateInput) {
  const program = athlete.running
  if (!program || program.assignment !== input.expected_assignment || program.draft !== input.draft) fail(409, 'RUNNING_UPDATE_NOT_RUNNING')
  const draft = getDraft(athlete, input.draft)
  expectVersion(draft.revision, input.expected_revision, 'RUNNING_UPDATE_DRAFT_STALE')
  const done = program.workouts.filter(row => row.state !== 'not_started').map(dayKey)
  expectVersion(canonical(done), canonical(input.expected_done), 'RUNNING_UPDATE_DONE_CHANGED')
  const { client: _client, name: _name, ...schedule } = draft.source.intake
  const { client: _oldClient, name: _oldName, ...oldSchedule } = program.source.intake
  expectVersion(canonical(schedule), canonical(oldSchedule), 'RUNNING_UPDATE_SCHEDULE_CHANGED')
  const compiled = compileWorksheet(draft.source)
  if (!compiled) fail(409, 'RUNNING_UPDATE_ENGINE_REFUSED')
  const comparable = (items: Workout['items']) => canonical(items.map(({ name, instruction, set_groups }) => ({ name, instruction, set_groups })))
  const changed: CoachCycleRunningDay[] = []
  const lastDone = program.workouts.filter(isDone).at(-1)?.scheduled_date
  if (!program.workouts.some(row => row.state === 'not_started')) fail(409, 'RUNNING_UPDATE_NO_WORKOUT_TO_DELIVER')
  for (const row of program.workouts) {
    const items = compiled.items.filter(item => item.week === row.week_ordinal && item.weekday === row.day_ordinal && item.status === 'programmed')
    if (comparable(row.items) === comparable(items) || isDone(row)) continue
    if (row.state === 'in_progress') fail(409, 'RUNNING_UPDATE_WORKOUT_STARTED')
    if (lastDone && row.scheduled_date! < lastDone) fail(409, 'RUNNING_UPDATE_EARLIER_OPEN_DAY_CHANGED')
    row.items = items
    row.receipt_id = uuid()
    row.version++
    changed.push(dayKey(row))
  }
  if (changed.length) {
    program.source = draft.source
    program.revisionId = uuid()
    program.release = uuid()
    athlete.resetVersion++
  }
  program.revision = draft.revision
  return {
    contract: 'coach-cycle-running-update/1', status: changed.length ? 'updated' : 'no_changes',
    request_id: input.request_id, draft_id: draft.draft_id, draft_revision: draft.revision,
    assignment_id: program.assignment, program_id: program.id, done_days: done, changed_days: changed,
    release_id: changed.length ? program.release : null, revision_id: changed.length ? program.revisionId : null,
  }
}

const nextCommands: Record<CoachExcelNextCycleOperation, Route> = {
  preview: athleteRoute<CoachExcelNextCyclePreviewInput>((athlete, input, state, headers) => preview(athlete, state, input, headers)),
  publish: athleteRoute(publish, true),
  status: athleteRoute<CoachExcelNextCycleStatusInput>((athlete, input, state) => {
    const contract = 'coach-excel-publish-status/3'
    const publication = state.publications[input.request_id]
    if (!publication || publication.athlete !== athlete.id) return { contract, request_id: input.request_id, status: 'not_found' }
    const { remaining: _remaining, closed_predecessor: _closed, ...receipt } = publication.result
    return { ...receipt, contract, remaining: receipt.status === 'pending' ? remaining(athlete) : [],
      source_hash: publication.sourceHash, content_hash: publication.contentHash,
      last_error: publication.lastError, activated_at: publication.activatedAt }
  }, false, true),
  cancel: athleteRoute<CoachExcelNextCycleCancelInput>((athlete, input, state) => {
    const queued = athlete.queued ? state.publications[athlete.queued].result : null
    if (!queued || queued.queue_id !== input.queue_id) fail(409, 'NEXT_CYCLE_QUEUE_VERSION_STALE')
    expectVersion(queued.queue_version, input.expected_queue_version, 'NEXT_CYCLE_QUEUE_VERSION_STALE')
    cancelQueue(state, athlete, 'coach_cancelled')
    return { contract: 'coach-excel-cancel/3', status: 'cancelled', queue_id: queued.queue_id, queue_version: queued.queue_version }
  }, true),
  running_state: athleteRoute(runningState),
  running_update: athleteRoute(runningUpdate, true),
  queued_state: athleteRoute((athlete, _input, state) => {
    const contract = 'coach-cycle-queued-state/1'
    if (!athlete.queued) return { contract, queued: false }
    const { program } = state.publications[athlete.queued]
    return { contract, queued: true, assignment_id: program.assignment, program_id: program.id, program_name: program.source.intake.name,
      start_on: program.source.intake.start, draft_id: program.draft, published_draft_revision: program.revision, queued_at: program.publishedAt }
  }),
}

function resetTarget(athlete: Athlete, body: WorkoutResetTarget) {
  if (!['workout', 'week'].includes(body.scope)) fail(400, 'workout_reset_input_invalid')
  const cycle = athlete.running
  const target = cycle?.workouts.find(row => row.workout_instance_id === body.workout_instance_id)
  if (!cycle || cycle.assignment !== body.assignment || !target) fail(403, 'workout_reset_denied')
  const candidates = body.scope === 'week' ? cycle.workouts.filter(row => row.week_ordinal === target.week_ordinal) : [target]
  if (candidates.some(row => row.state === 'in_progress')) fail(409, 'workout_reset_in_progress')
  const rows = candidates.filter(isDone)
  if (!rows.length) fail(409, 'workout_reset_not_done')
  return { rows, summary: { scope: body.scope, instance_ids: rows.map(row => row.workout_instance_id),
    counts: {
      sets: rows.reduce((total, row) => total + (row.logged ? row.items.flatMap(item => item.set_groups).reduce((sum, set) => sum + set.sets_min, 0) : 0), 0),
      done: rows.filter(row => row.state === 'completed').length, skipped: rows.filter(row => row.state === 'skipped').length,
    } } }
}

export const cycleRoutes: Record<string, Route> = {
  ...Object.fromEntries(Object.entries(COACH_EXCEL_BETA_DRAFT_PATHS).map(([operation, path]) =>
    [path, draftRoute(operation as CoachCycleDraftOperation)])),
  ...Object.fromEntries(Object.entries(COACH_EXCEL_NEXT_CYCLE_PATHS).map(([name, path]) => {
    const operation = name as CoachExcelNextCycleOperation
    const handler = nextCommands[operation]
    return [path, { ...handler, run(state, body, headers) {
      if (!isCoachExcelNextCycleInput(operation, body)) fail(400, 'invalid_request_body')
      if ('expected_gate_epoch' in body && body.expected_gate_epoch !== 1) fail(403, 'access_denied')
      return handler.run(state, body, headers)
    } } satisfies Route]
  })),
  '/api/coach-restart-cycle-v1': athleteRoute<CoachCycleRestartInput>((athlete, input, state) => {
    if (!isCoachCycleRestartInput(input)) fail(400, 'restart_input_invalid')
    const queued = athlete.queued ? state.publications[athlete.queued] : null
    const running = athlete.running
    if (!queued || !running || queued.predecessor !== running.assignment
      || queued.result.queue_version !== input.expected_queue_version) fail(409, 'restart_queue_stale')
    if (running.workouts.some(row => row.state === 'in_progress')) fail(409, 'restart_workout_in_progress')
    const today = phoenixDate.format(Date.now())
    if (input.start_on < today || input.start_on > offsetDate(today, 60)) fail(400, 'restart_input_invalid')
    const first = queued.program.workouts[0]?.original_date
    if (!first) fail(409, 'restart_queue_stale')
    for (const row of queued.program.workouts) {
      const offset = (Date.parse(row.original_date!) - Date.parse(first)) / 86_400_000
      row.scheduled_date = offsetDate(input.start_on, offset)
    }
    queued.program.restartOn = input.start_on
    const now = isoNow()
    const reset_id = uuid()
    const program = running.source.intake.name
    athlete.history.push({ ...running, workouts: running.workouts.filter(isDone) })
    athlete.resetEvents.push({ id: reset_id, assignment: running.assignment, program, title: `Restarted ${program}`, at: now })
    athlete.queued = null
    athlete.running = queued.program
    athlete.resetVersion++
    state.generation++
    queued.result = { ...queued.result, status: 'activated', remaining: 0, closed_predecessor: true }
    queued.activatedAt = now
    return { reset_id, assignment_id: queued.program.assignment, queue_version: queued.result.queue_version, start_on: input.start_on }
  }, true),
  '/api/coach-workout-reset-preview-v1': athleteRoute<WorkoutResetTarget>((athlete, input) =>
    ({ ...resetTarget(athlete, input).summary, expected_version: String(athlete.resetVersion) })),
  '/api/coach-workout-reset-v1': athleteRoute<WorkoutResetTarget & { expected_version: string }>((athlete, input) => {
    expectVersion(String(athlete.resetVersion), input.expected_version, 'workout_reset_stale')
    const { rows, summary: result } = resetTarget(athlete, input)
    const at = isoNow()
    const reset_id = uuid()
    const first = rows[0]
    const title = input.scope === 'week' ? `Cleared Week ${first.week_ordinal}`
      : `Cleared ${weekdays[first.day_ordinal - 1]}, Week ${first.week_ordinal}`
    athlete.resetEvents.push({ id: reset_id, assignment: first.assignment_id, program: first.program_name, title, at })
    const new_receipt_ids = rows.map(row => {
      Object.assign(row, { state: 'not_started', logged: false, performedAt: null, openedAt: null, earlierVersion: false, note: null,
        receipt_id: uuid(), version: row.version + 1, updated_at: at, activityId: uuid(), sessionId: uuid() })
      return row.receipt_id
    })
    athlete.resetVersion++
    return { ...result, reset_id, new_receipt_ids }
  }, true),
}
