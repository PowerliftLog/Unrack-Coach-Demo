import type { CoachActivityPlannedExerciseV1, CoachAthleteMetricsV1, CoachRecentActivityCursorV1, CoachRecentActivityItemV1, CoachWorkoutActivityDetailV1, ProgrammingMaxesV1, ProgrammingMaxRecordV1, SaveProgrammingMaxV1Input, SystemTrackedExerciseV1, TrainingReportV1 } from '../../lib/coach-api'
import { weekdays } from '../../lib/coach-sheet-layout'
import { estimatedOneRepMax } from '../../lib/estimated-1rm'
import type { Athlete, Program, State, Workout } from './model'
import { athleteRoute, expectVersion, fail, page, route, type ApiInput, type Route } from './route'
import { gymId, hashToken, isoNow, offsetDate, uuid } from './seed'

const programList = (athlete: Athlete) => [...athlete.history, ...(athlete.running ? [athlete.running] : [])]
const sessions = (athlete: Athlete) => programList(athlete).flatMap(program => program.workouts
  .filter(row => row.performedAt !== null).map(row => ({ program, row, at: row.performedAt! })))
  .sort((left, right) => right.at.localeCompare(left.at) || right.row.activityId.localeCompare(left.row.activityId))
const scope = (athlete: Athlete) => ({ contract_version: 1 as const, gym_id: gymId, athlete_id: athlete.id })
const derivedId = (base: string, suffix: string) => `${base.slice(0, 24)}${hashToken(base + suffix).slice(0, 12)}`
const resolution = { of_max_id: null, resolved_weight: null, resolved_max_effective_from: null, resolved_at: null }
const findProgram = (state: State, assignment: string) => {
  for (const athlete of Object.values(state.athletes)) {
    if (athlete.erased || athlete.removedAt) continue
    const program = programList(athlete).find(row => row.assignment === assignment)
    if (program) return { athlete, program }
  }
  return fail(403, 'access_denied')
}
const detailToken = (athlete: Athlete, program: Program) => hashToken(`${program.revisionId}:${program.revision}:${athlete.resetVersion}`)
const locked = (row: Workout) => row.state !== 'not_started'

function richExercises(row: Workout) {
  return row.items.map((item, index) => ({
    mode: 'replace', identity_token: derivedId(row.logical_day_id, item.block_id), ordinal: index + 1,
    group_ordinal: null, status: 'programmed', name: item.name, instruction: item.instruction.trim() || null,
    note: null, protocol: item.prescription, set_groups: item.set_groups.map(set => ({
      ...set, ...resolution, identity_token: derivedId(row.logical_day_id, `${item.block_id}:${set.ordinal}`),
    })),
  }))
}
function activityRow(athlete: Athlete, row: Workout, at: string): CoachRecentActivityItemV1 & { outcome: 'completed' | 'skipped' } {
  return { activity_id: row.activityId, athlete_id: athlete.id, roster_name: athlete.profile.name,
    assignment_id: row.assignment_id, program_name: row.program_name, day_label: row.title,
    outcome: row.state === 'skipped' ? 'skipped' : 'completed', performed_at: at, recorded_at: at }
}
const recent = (athlete: Athlete) => sessions(athlete).map(({ row, at }) => activityRow(athlete, row, at))
function recentWorkoutWindow() {
  const today = new Date().toISOString().slice(0, 10)
  return { window_start: `${offsetDate(today, -6)}T00:00:00.000Z`, window_end: `${offsetDate(today, 1)}T00:00:00.000Z` }
}
const activityCounts = (rows: CoachRecentActivityItemV1[]) => ({
  completed: rows.filter(row => row.outcome === 'completed').length,
  skipped: rows.filter(row => row.outcome === 'skipped').length,
})
const activityCursor = ({ recorded_at, activity_id }: CoachRecentActivityItemV1) => ({ recorded_at, activity_id })
const activityOrder = (a: CoachRecentActivityCursorV1, b: CoachRecentActivityCursorV1) =>
  Date.parse(b.recorded_at) - Date.parse(a.recorded_at) || b.activity_id.localeCompare(a.activity_id)
const resets = (athlete: Athlete): CoachRecentActivityItemV1[] => athlete.resetEvents.map(event => ({
  activity_id: event.id, athlete_id: athlete.id, roster_name: athlete.profile.name, assignment_id: event.assignment,
  program_name: event.program, day_label: event.title, outcome: 'reset', performed_at: event.at, recorded_at: event.at,
}))

function activityPage(rows: CoachRecentActivityItemV1[], input: { cursor: CoachRecentActivityCursorV1 | null; page_size: number }) {
  const { cursor, page_size } = input
  if (!Number.isInteger(page_size) || page_size < 1 || page_size > 20) fail(400, 'invalid_request_body')
  // Use the ordering key so paging still works if a newer reset removed the cursor's session.
  const after = cursor ? rows.filter(row => activityOrder(row, cursor) > 0) : rows
  return { contract_version: 1 as const, ...page(after.sort(activityOrder), null, page_size, activityCursor) }
}
function performed(row: Workout, defaultUnit: Program['source']['intake']['unit']) {
  if (!row.logged) return []
  return row.items.map(item => ({
    name: item.name, block: item.block_id,
    sets: item.set_groups.flatMap(group => Array.from({ length: group.sets_min }, (_, index) => ({
      id: derivedId(row.sessionId, `${item.block_id}:${group.ordinal}:${index}`), group, set_number: index + 1,
      weight: group.exact_weight, unit: group.exact_weight === null ? null : group.unit_override ?? defaultUnit,
      reps: group.dose_mode === 'reps' ? group.dose_min : group.dose_mode === 'amrap' ? 7 : null,
      rpe: 7 + index * 0.5, note: index === group.sets_min - 1 ? 'Good bar speed.' : null,
    }))),
  }))
}

function activityDetail(athlete: Athlete, program: Program, row: Workout, at: string, catalog: State['catalog']): CoachWorkoutActivityDetailV1 {
  const { name, unit, start, weeks } = program.source.intake
  const { day_label: _day, ...base } = activityRow(athlete, row, at)
  const done = base.outcome === 'completed'
  const plannedExercises = richExercises(row).map((exercise): CoachActivityPlannedExerciseV1 => ({
    revision_exercise_row_id: exercise.identity_token, ordinal: exercise.ordinal, group_ordinal: null,
    exercise_name: exercise.name, exercise_instruction: exercise.instruction, movement_note: exercise.note,
    protocol: exercise.protocol, status: exercise.status,
    exercise_id: catalog.find(item => item.name === exercise.name)?.exercise_id ?? null, track_in_metrics: false,
    set_groups: exercise.set_groups.map(({ mode: _mode, identity_token, ...set }) => ({ ...set, revision_set_group_id: identity_token })),
  }))
  return {
    ...base, contract_version: 1,
    session: { id: row.sessionId, state: row.state, athlete_note: done ? row.note : null,
      started_at: done ? at : null, completed_at: done ? at : null, skipped_at: done ? null : at,
      skip_reason: done ? null : row.note, created_at: at, updated_at: at },
    delivery: { receipt_id: row.receipt_id!, acknowledged_at: at, opened_at: done ? at : null, consumed_at: at },
    planned: {
      revision_day_id: row.logical_day_id, revision: { program_name: name, cycle_label: name,
        default_unit: unit, plate_increment: unit === 'lb' ? 5 : 2.5, start_on: start, end_on: offsetDate(start, weeks * 7 - 1) },
      block: { ordinal: 1, label: name, planned_weeks: weeks }, week: {
        ordinal: row.week_ordinal, ordinal_in_block: row.week_ordinal, label: `Week ${row.week_ordinal}`,
      },
      day: { ordinal: row.day_ordinal, label: row.title, subtitle: null, workout_instruction: null },
      movement_groups: [], ungrouped_exercises: plannedExercises,
    },
    performed_exercises: performed(row, unit).map((exercise, index) => ({
      id: derivedId(row.sessionId, exercise.block), revision_exercise_row_id: plannedExercises[index].revision_exercise_row_id,
      athlete_note: null, created_at: at, updated_at: at, sets: exercise.sets.map(set => ({
        id: set.id, revision_set_group_id: plannedExercises[index].set_groups[set.group.ordinal - 1].revision_set_group_id,
        set_number: set.set_number, actual_reps: set.reps, actual_seconds: null, actual_steps: null,
        actual_distance: null, actual_distance_unit: null, actual_weight: set.weight, actual_weight_unit: set.unit,
        actual_rpe: set.rpe, completed: true, athlete_note: set.note, device_updated_at: at, created_at: at, updated_at: at,
      })),
    })),
  }
}

function tracking(athlete: Athlete, state: State) {
  const exercises = (ids: string[]) => state.catalog.filter(row => ids.includes(row.exercise_id))
  const competition = Object.entries(state.competition) as [SystemTrackedExerciseV1['lift'], string][]
  const system_required = competition.map(([lift, id]) => ({ ...state.catalog.find(row => row.exercise_id === id)!, lift }))
  return { contract_version: 1, tracking_version: athlete.trackingVersion, system_required,
    coach_required: exercises(athlete.coachRequired), athlete_added: exercises(athlete.athleteAdded),
    effective: exercises([...Object.values(state.competition), ...athlete.coachRequired, ...athlete.athleteAdded]) }
}
function maxes(athlete: Athlete, state: State): ProgrammingMaxesV1 {
  const { profile_version, tested_1rm_squat, tested_1rm_bench, tested_1rm_deadlift, tested_1rm_unit } = athlete.profile
  const latest = (id: string, type: ProgrammingMaxRecordV1['max_type']) => athlete.maxes
    .filter(row => row.exercise_id === id && row.max_type === type)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from) || b.same_day_version - a.same_day_version)[0] ?? null
  return { ...scope(athlete), profile: { profile_version, tested_1rm_squat, tested_1rm_bench, tested_1rm_deadlift, tested_1rm_unit },
    maxes: athlete.maxes, candidates: [], basis_options: state.catalog.map(row => ({
      ...row, default_basis_exercise_id: null, archived_at: null,
      latest_tested_1rm: latest(row.exercise_id, 'tested_1rm'), latest_training_max: latest(row.exercise_id, 'training_max'),
    })) }
}
function saveMax(athlete: Athlete, input: Omit<SaveProgrammingMaxV1Input, 'target_gym' | 'target_athlete' | 'request_id'>): ProgrammingMaxRecordV1 {
  if (input.expected_profile_version !== null) expectVersion(athlete.profile.profile_version, input.expected_profile_version, 'profile_changed')
  const { exercise_id, max_type, value, unit, effective_from, source } = input
  const versions = athlete.maxes.filter(row => row.exercise_id === exercise_id && row.max_type === max_type && row.effective_from === effective_from)
  const row = { id: uuid(), exercise_id, max_type, value, unit, effective_from, source,
    same_day_version: Math.max(0, ...versions.map(row => row.same_day_version)) + 1,
    source_profile_version: input.expected_profile_version, source_candidate_id: input.candidate_id, created_at: isoNow() }
  athlete.maxes.push(row)
  return row
}

function metrics(athlete: Athlete, state: State): CoachAthleteMetricsV1 {
  const recent_sessions = sessions(athlete).slice(0, 30).map(({ program, row, at }) => ({
    workout_session_id: row.sessionId, assignment_id: row.assignment_id,
    completed_at: row.state === 'completed' ? at : null, state: row.state,
    exercises: performed(row, program.source.intake.unit).slice(0, 10).map(exercise => ({
      exercise_id: state.catalog.find(item => item.name === exercise.name)?.exercise_id ?? null, name: exercise.name,
      sets: exercise.sets.map(set => ({ set_log_id: set.id, reps: set.reps, weight: set.weight, unit: set.unit, rpe: set.rpe, completed: true })),
    })),
  }))
  return { ...scope(athlete), tracking_version: athlete.trackingVersion, recent_sessions,
    tracked_lifts: tracking(athlete, state).effective.map(lift => {
      const rows = recent_sessions.flatMap(session => session.exercises.filter(row => row.exercise_id === lift.exercise_id)
        .flatMap(row => row.sets.filter(set => set.weight !== null && set.unit).map(set => ({ ...set, at: session.completed_at }))))
      const best = rows.filter(row => row.unit === 'lb').sort((a, b) => b.weight! - a.weight!)[0]
      const estimate = rows.reduce<number | null>((highest, set) => {
        const value = estimatedOneRepMax(set)
        return value === null ? highest : Math.max(highest ?? value, value)
      }, null)
      return { ...lift, top_weight: best?.weight ?? null, top_unit: best?.unit ?? null,
        estimated_1rm: estimate, estimated_1rm_unit: estimate === null ? null : 'lb', latest_at: rows[0]?.at ?? null }
    }),
  }
}

export const athleteRoutes: Record<string, Route> = {
  '/api/coach-athlete-calendar-v1': athleteRoute(athlete => {
    const workouts = programList(athlete).flatMap(program => program.workouts.map(
      ({ activityId: _activity, sessionId: _session, performedAt: _performed, openedAt: _opened,
        earlierVersion: _earlier, logged: _logged, items: _items, ...workout }) => workout))
    if (new Set(workouts.map(row => row.workout_instance_id)).size !== workouts.length) {
      fail(502, 'invalid_upstream_response')
    }
    return { contract_version: 1, workouts }
  }),
  '/api/coach-assignment-detail-v5': route<ApiInput<'getCoachAssignmentDetailV5'>>((state, input) => {
    const { athlete, program } = findProgram(state, input.assignment)
    const { start, name, unit, weeks, days } = program.source.intake
    const startWeekday = new Date(`${start}T00:00:00Z`).getUTCDay() || 7
    return {
      contract_version: 5, detail_read_token: detailToken(athlete, program), program_id: program.id,
      assignment_id: program.assignment, athlete_id: athlete.id, program_name: name, program_status: 'active',
      assignment_status: athlete.running === program ? 'active' : 'completed', builder_version: program.revision,
      default_unit: unit, plate_increment: unit === 'lb' ? 5 : 2.5, phase4_editable: false, publish_boundary: null,
      calendar: { version: 2, start_on: start, selected_weekdays: days.map(day => weekdays.indexOf(day) + 1) },
      authoring: { readiness: 'ready', ready_builder_version: program.revision, ready_at: program.publishedAt, pending_undo: null },
      weeks: Array.from({ length: weeks }, (_, week) => ({
        week_identity_token: derivedId(program.assignment, String(week)), week_ordinal: week + 1,
        days: weekdays.map((day, index) => {
          const row = program.workouts.find(row => row.week_ordinal === week + 1 && row.day_ordinal === index + 1)
          return { day_identity_token: row?.logical_day_id ?? null, day_ordinal: index + 1,
            label: row?.title ?? null, planned_date: offsetDate(start, week * 7 + (index + 1 - startWeekday + 7) % 7),
            status: row ? 'workout' : 'unscheduled', locked_any: row ? locked(row) : false, exercise_count: row?.items.length ?? 0,
            set_row_count: row?.items.reduce((sum, item) => sum + item.set_groups.length, 0) ?? 0,
            system_weekday: day, workout_title: row?.title ?? null }
        }),
      })),
    }
  }),
  '/api/coach-assignment-day-v6': route<ApiInput<'getCoachAssignmentDayV6'>>((state, input) => {
    const { athlete, program } = findProgram(state, input.assignment)
    const token = detailToken(athlete, program)
    expectVersion(token, input.expected_detail_read_token, 'assignment_read_changed')
    const row = program.workouts.find(workout => workout.logical_day_id === input.day_identity_token)
    if (!row) fail(403, 'access_denied')
    return { contract_version: 6, detail_read_token: token, program_id: program.id, assignment_id: program.assignment,
      builder_version: program.revision, percent_basis_options: [], day: { mode: 'editable', content: {
        identity_token: row.logical_day_id, ordinal: row.day_ordinal, label: row.title, subtitle: null,
        marked_rest: false, workout_instruction: null, movement_groups: [], ungrouped_exercises: richExercises(row),
        locked: locked(row), locked_any: locked(row), planned_date: row.original_date, system_weekday: weekdays[row.day_ordinal - 1],
        workout_title: row.title, day_editable: !locked(row), day_unsupported_reason: null,
      } } }
  }),
  '/api/coach-athlete-recent-workouts-v1': athleteRoute(athlete => {
    const { window_start, window_end } = recentWorkoutWindow()
    const rows = recent(athlete).filter(row => row.performed_at < window_end)
    const inside = rows.filter(row => row.performed_at >= window_start)
    return { ...scope(athlete), window_start, window_end, items: inside.slice(0, 5),
      summary: { ...activityCounts(inside), last_session: rows[0] ?? null } }
  }),
  '/api/coach-recent-activity-page-v1': route<ApiInput<'getCoachRecentActivityPageV1'>>((state, input) => {
    const rows = Object.values(state.athletes).filter(athlete => !athlete.erased && !athlete.removedAt)
      .flatMap(recent)
    return activityPage(rows, input)
  }),
  '/api/coach-athlete-activity-page-v1': athleteRoute<ApiInput<'getCoachAthleteActivityPageV1'>>((athlete, input, _state, headers) => {
    const rows = recent(athlete), latest = rows[0]
    const { window_start, window_end } = recentWorkoutWindow()
    const inside = rows.filter(row => row.performed_at >= window_start && row.performed_at < window_end)
    const includeResets = headers.get('x-unrack-workout-resets') === '1'
    return { ...activityPage(includeResets ? [...rows, ...resets(athlete)] : rows, input),
      summary: { ...activityCounts(inside), last_session: latest ? { performed_at: latest.performed_at, day_label: latest.day_label } : null } }
  }),
  '/api/coach-workout-activity-detail-v1': route<ApiInput<'getCoachWorkoutActivityDetailV1'>>((state, input) => {
    for (const athlete of Object.values(state.athletes)) {
      if (athlete.erased || athlete.removedAt) continue
      const found = sessions(athlete).find(({ row }) => row.activityId === input.activity_id)
      if (found) return activityDetail(athlete, found.program, found.row, found.at, state.catalog)
    }
    return fail(403, 'access_denied')
  }),
  '/api/coach-athlete-notes-v1': athleteRoute(athlete => athlete.notes),
  '/api/save-coach-athlete-notes-v1': athleteRoute<ApiInput<'saveCoachAthleteNotesV1'>>((athlete, input) => {
    expectVersion(athlete.notes.version, input.expected_version, 'serialization_retry')
    athlete.notes = { ...athlete.notes, text: input.note_text, version: athlete.notes.version + 1, updated_at: isoNow() }
    return athlete.notes
  }, true),
  '/api/coach-athlete-profile-v1': athleteRoute(athlete => athlete.profile),
  '/api/save-coach-athlete-profile-v1': athleteRoute<ApiInput<'saveAthleteProfileV1'>>((athlete, input, state) => {
    expectVersion(athlete.profile.profile_version, input.expected_version, 'profile_changed')
    if (athlete.profile.name !== input.profile.name.trim()) state.generation++
    athlete.profile = { ...athlete.profile, ...input.profile, name: input.profile.name.trim(),
      profile_version: athlete.profile.profile_version + 1, updated_at: isoNow(), updated_by: 'coach' }
    return athlete.profile
  }, true),
  '/api/coach-athlete-tracking-v1': athleteRoute((athlete, _input, state) => tracking(athlete, state)),
  '/api/save-coach-athlete-tracking-v1': athleteRoute<ApiInput<'setCoachTrackingV1'>>((athlete, input, state) => {
    expectVersion(athlete.trackingVersion, input.expected_version, 'profile_changed')
    const desired = new Set(athlete.coachRequired)
    if (input.required) desired.add(input.exercise_id)
    else desired.delete(input.exercise_id)
    athlete.coachRequired = [...desired]
    athlete.trackingVersion++
    return tracking(athlete, state)
  }, true),
  '/api/set-gym-competition-exercise-v1': route<ApiInput<'setGymCompetitionExerciseV1'>>((state, input) => {
    if (!state.catalog.some(row => row.exercise_id === input.target_exercise)) fail(403, 'access_denied')
    state.competition[input.target_lift] = input.target_exercise
    for (const athlete of Object.values(state.athletes)) athlete.trackingVersion++
    return { lift: input.target_lift, exercise_id: input.target_exercise }
  }, true),
  '/api/coach-programming-maxes-v1': athleteRoute((athlete, _input, state) => maxes(athlete, state)),
  '/api/save-coach-programming-max-v1': athleteRoute<SaveProgrammingMaxV1Input>((athlete, input, state) => {
    if (!state.catalog.some(row => row.exercise_id === input.exercise_id)) fail(403, 'access_denied')
    return saveMax(athlete, input)
  }, true),
  '/api/dismiss-coach-max-candidate-v1': athleteRoute<ApiInput<'dismissProgrammingMaxCandidateV1'>>(() =>
    fail(409, 'candidate_evidence_changed'), true),
  '/api/coach-athlete-metrics-v1': athleteRoute((athlete, _input, state) => metrics(athlete, state)),
  '/api/coach-athlete-exercise-history-v1': athleteRoute(athlete => ({ ...scope(athlete), sessions: sessions(athlete)
    .filter(({ row }) => row.logged).slice(0, 40).map(({ row, program, at }) => ({
      completed_at: at, exercises: performed(row, program.source.intake.unit).map(exercise => ({
        name: exercise.name, sets: exercise.sets.map(set => ({
          reps: set.reps, weight: set.weight, unit: set.unit, rpe: set.rpe, note: set.note,
          planned_dose_mode: set.group.dose_mode, planned_min: set.group.dose_min, planned_max: set.group.dose_max,
          planned_weight: set.group.exact_weight, planned_unit: set.unit, planned_effort: set.group.qualitative,
        })),
      })),
    })) })),
  '/api/coach-max-report-inbox-v1': route<ApiInput<'getCoachMaxReportInboxV1'>>((state, input) => {
    const rows = state.maxReports.filter(row => !input.target_athlete || row.athlete_id === input.target_athlete)
      .filter(row => !state.athletes[row.athlete_id].removedAt)
    return { contract_version: 1, gym_id: gymId, total_pending: rows.length,
      ...page(rows, input.cursor, input.page_size, ({ reported_at, report_id }) => ({ reported_at, report_id })) }
  }),
  '/api/review-coach-max-report-v1': athleteRoute<ApiInput<'reviewCoachMaxReportV1'>>((athlete, input, state) => {
    const report = state.maxReports.find(row => row.report_id === input.report_id && row.athlete_id === athlete.id)
    if (!report) fail(409, 'max_report_changed')
    const max = input.action === 'approve' ? saveMax(athlete, {
      exercise_id: report.exercise_id, max_type: 'tested_1rm', value: report.value, unit: report.unit,
      effective_from: input.effective_from!, source: 'profile_approval', expected_profile_version: report.profile_version, candidate_id: null,
    }) : null
    state.maxReports = state.maxReports.filter(row => row !== report)
    return { contract_version: 1, report_id: report.report_id, state: max ? 'approved' : 'dismissed', max }
  }, true),
  '/api/coach-training-report-v1': athleteRoute<ApiInput<'getCoachTrainingReportV1'>>((athlete, input, state): TrainingReportV1 => {
    const program = programList(athlete).find(row => row.assignment === input.assignment_id)
    if (!program) fail(403, 'access_denied')
    const contract = { contract_version: 1 as const, assignment_id: input.assignment_id }
    if (!program.workouts.every(row => row.performedAt)) return { ...contract, ready: false, completed_at: null, summary: null }
    const logged = program.workouts.filter(row => row.logged)
    const sets = logged.flatMap(row => performed(row, program.source.intake.unit).flatMap(exercise => exercise.sets.map(set => ({
      ...set, exercise_name: exercise.name, performed_at: row.performedAt!,
      exercise_id: state.catalog.find(item => item.name === exercise.name)?.exercise_id ?? null,
    }))))
    return { ...contract, ready: true, completed_at: program.workouts.at(-1)!.performedAt!, summary: {
      sessions: program.workouts.length, completed_sessions: logged.length, logged_sets: sets.length, volume_unit: 'lb',
      total_volume: sets.reduce((sum, set) => sum + (set.weight ?? 0) * (set.reps ?? 0) * (set.unit === 'kg' ? 2.20462 : 1), 0),
      average_rpe: sets.length ? sets.reduce((sum, set) => sum + set.rpe, 0) / sets.length : null,
      top_sets: sets.filter(set => set.weight !== null && set.reps !== null && set.unit !== null)
        .sort((a, b) => b.weight! - a.weight!).slice(0, 10).map(({ exercise_id, exercise_name, weight, unit, reps, rpe, performed_at }) => ({
          exercise_id, exercise_name, weight: weight!, unit: unit!, reps: reps!, rpe, performed_at,
        })),
    } }
  }),
}
