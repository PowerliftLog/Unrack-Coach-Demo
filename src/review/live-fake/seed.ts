import type { CoachLibraryTemplateRecord } from '../../lib/coach-library-template-api'
import type { Sheet } from '@fortune-sheet/core'
import { localToday } from '../../lib/local-date'
import { generate, initialBlockIds, type Intake } from '../../lib/coach-sheet-layout'
import type { CoachCycleDraftRecord } from '../../lib/coach-cycle-draft-api'
import type { Athlete, Program, State, Workout } from './model'
import { compileWorksheet } from './worksheet'

export const fixtureId = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`
export const coachAccount = { subject: fixtureId(1), id: fixtureId(2), email: 'coach@fictional.test', password: 'local-review' }
export const gymId = fixtureId(3)
export const athleteIds = { qa: fixtureId(11), pilot: fixtureId(12), restart: fixtureId(13), alpha: fixtureId(14), draftOnly: fixtureId(15) }
export const isoNow = () => new Date().toISOString()
export const dateAt = (day: string) => `${day}T18:00:00.000Z`
export const offsetDate = (day: string, delta: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10)
export const uuid = () => crypto.randomUUID()
export const hashToken = (text: string) => {
  // A local equality token. Its width is part of the production response contract.
  let first = 2166136261, second = 2246822507
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index)
    first = Math.imul(first ^ code, 16777619)
    second = Math.imul(second ^ code, 3266489909)
  }
  return [first, second].map(part => (part >>> 0).toString(16).padStart(8, '0')).join('').repeat(4)
}

const exerciseNames = [['Squat', 'Romanian Deadlift'], ['Bench Press', 'Dumbbell Row'], ['Deadlift', 'Split Squat']]
export function makeSource(intake: Intake, {
  percent = false, amrap = false, exercises = exerciseNames, prescription,
}: {
  percent?: boolean; amrap?: boolean; exercises?: string[][]
  prescription?: (lane: number, accessory: boolean, week: number) => string
} = {}): CoachCycleDraftRecord['source'] {
  const counts = Object.fromEntries(intake.days.map(day => [day, 2]))
  const blockIds = initialBlockIds(intake, counts)
  const sheets = generate(intake, counts)
  for (const { r, c, v } of sheets[0].celldata ?? []) {
    const week = (r - 1) % (intake.weeks + 1)
    if (r < 2 || week < 1 || !v || c % 5 < 1 || c % 5 > 3) continue
    const lane = Math.floor(c / 5)
    const accessory = r >= intake.weeks + 2
    const name = exercises[lane % exercises.length][Number(accessory)]
    const value = c % 5 === 1 ? (week === 1 ? name : '')
      : c % 5 === 3 ? (accessory ? '' : 'Keep each rep controlled.')
      : prescription ? prescription(lane, accessory, week)
      : accessory ? '3x8 @ 45' : percent && lane === 0 && week <= 2 ? `3x5 @ ${65 + week * 5}%`
      : amrap && lane === 0 && week === intake.weeks ? '1x5+ @ 180' : `3x5 @ ${160 + week * 5 + lane * 10}`
    v.v = v.m = value
  }
  return { format: 'unrack-generated-cycle-v1', intake, counts, blockIds, sheets }
}

export function makeLibraryTemplate(template_id: string, source: CoachCycleDraftRecord['source']): CoachLibraryTemplateRecord {
  const { intake } = source
  return {
    template_id, gym_id: gymId, owner_coach_id: coachAccount.id, name: intake.name, revision: 1,
    updated_at: isoNow(), weeks: intake.weeks, days: intake.days, can_edit: true,
    source, source_hash: hashToken(JSON.stringify(source)),
  }
}

export function seedLibraryTemplates(): State['libraryTemplates'] {
  const intake: Intake = { client: '', name: 'Fictional Library Template — 3 day', weeks: 4,
    days: ['Monday', 'Wednesday', 'Friday'], start: localToday(), unit: 'lb' }
  const template = makeLibraryTemplate(fixtureId(130), makeSource(intake))
  return { [template.template_id]: template }
}

export function draftRecord(athlete: string, draft: string, source: CoachCycleDraftRecord['source'], revision = 1): CoachCycleDraftRecord {
  return { draft_id: draft, gym_id: gymId, athlete_id: athlete, revision, source, publishable: false,
    source_hash: hashToken(JSON.stringify(source)), updated_at: isoNow() }
}

export function makeProgram(draft: CoachCycleDraftRecord, publishedAt = isoNow()): Program {
  const { source, revision, draft_id: draftId } = draft
  const schedule = compileWorksheet(source)!
  const assignment = uuid()
  return {
    id: uuid(), assignment, draft: draftId, revision, revisionId: uuid(), release: uuid(), source, publishedAt,
    workouts: schedule.schedule.filter(slot => !slot.marked_rest).map(slot => ({
      assignment_id: assignment, workout_instance_id: uuid(), receipt_id: uuid(), logical_day_id: uuid(),
      title: slot.day, program_name: source.intake.name, week_ordinal: slot.week, day_ordinal: slot.weekday,
      original_date: slot.scheduled_date, scheduled_date: slot.scheduled_date, version: 1, state: 'not_started', updated_at: null,
      note: null, activityId: uuid(), sessionId: uuid(), performedAt: null, openedAt: null, earlierVersion: false, logged: false,
      items: schedule.items.filter(item => item.week === slot.week && item.weekday === slot.weekday && item.status === 'programmed'),
    })),
  }
}

export function makeAthlete(id: string, name: string, pairedAt: string | null = null): Athlete {
  const scope = { contract_version: 1 as const, gym_id: gymId, athlete_id: id }
  return {
    id, membership: uuid(), pairingEpoch: uuid(), pairedAt, revokedAt: null, invite: null, removedAt: null, erased: false,
    profile: { ...scope, name, sex_category: null, bodyweight_value: null, bodyweight_unit: null,
      preferred_weight_unit: 'lb', tested_1rm_squat: null, tested_1rm_bench: null, tested_1rm_deadlift: null,
      tested_1rm_unit: 'lb', profile_version: 0, updated_at: isoNow(), updated_by: null },
    notes: { ...scope, text: '', version: 0, updated_at: null },
    maxes: [], coachRequired: [], athleteAdded: [], trackingVersion: 0,
    drafts: {}, deletedDrafts: [], running: null, queued: null, history: [], resetVersion: 1, resetEvents: [],
  }
}

export function seedState(today = localToday()): State {
  const monday = offsetDate(today, -((new Date(dateAt(today)).getUTCDay() + 6) % 7))
  const start = offsetDate(monday, -14), nextStart = offsetDate(monday, 7)
  const qa = makeAthlete(athleteIds.qa, 'Fictional PWA Excel QA — Nov 13', dateAt(start))
  const pilot = makeAthlete(athleteIds.pilot, 'Fictional Coach Cycle Pilot — Nov 13', dateAt(start))
  const restart = makeAthlete(athleteIds.restart, 'Fictional Restart Block — Dec 1', dateAt(start))
  const alpha = makeAthlete(athleteIds.alpha, 'Alpha Tester')
  const draftOnly = makeAthlete(athleteIds.draftOnly, 'Fictional Draft Only — Dec 2', dateAt(start))
  const catalog = exerciseNames.flat().map((name, index) => ({ exercise_id: fixtureId(101 + index), name }))
  const author = (athlete: Athlete, index: number, name: string, date: string, options?: Parameters<typeof makeSource>[1]) => {
    const id = fixtureId(index)
    const record = draftRecord(athlete.id, id, makeSource({ client: athlete.id, name, weeks: 4,
      days: ['Monday', 'Wednesday', 'Friday'], start: date, unit: 'lb' }, options))
    athlete.drafts[id] = record
    return record
  }
  const qaDraft = author(qa, 21, 'Switch QA Nov 17', start)
  qa.running = makeProgram(qaDraft, dateAt(start))
  const unsent = structuredClone(qaDraft.source)
  const prescription = (unsent.sheets[0] as Sheet).celldata!.find(cell => cell.r === 5 && cell.c === 2)!.v!
  prescription.v = prescription.m = '3x5 @ 190'
  qa.drafts[qaDraft.draft_id] = draftRecord(qa.id, qaDraft.draft_id, unsent, 2)

  pilot.running = makeProgram(author(pilot, 22, 'Next Cycle E2E B — Nov 15', start, { amrap: true }), dateAt(start))
  const restartStart = offsetDate(monday, -21)
  restart.running = makeProgram(author(restart, 23, 'Restart Rehearsal Cycle', restartStart), dateAt(restartStart))
  author(qa, 24, 'Strength Base', nextStart)
  author(pilot, 25, 'Four-Week Powerlifting Block', offsetDate(start, 28), { percent: true })
  author(restart, 26, 'Technique and Volume', nextStart)
  author(draftOnly, 30, 'First Strength Cycle', nextStart)

  function finish(workout: Workout, completed: boolean, note?: string) {
    workout.state = completed ? 'completed' : 'skipped'
    workout.logged = completed
    workout.performedAt = workout.updated_at = workout.scheduled_date! >= today ? isoNow() : dateAt(workout.scheduled_date!)
    workout.note = note ?? (completed ? null : 'Schedule conflict')
  }
  const qaFinished = today >= offsetDate(monday, 2) ? 8 : 7
  qa.running.workouts.slice(0, qaFinished).forEach((workout, index) => {
    finish(workout, index % 3 !== 2, index === 0 ? 'Last set moved well.' : undefined)
    workout.earlierVersion = workout.week_ordinal === 2 && workout.state === 'completed'
  })
  qa.running.workouts[qaFinished].openedAt = isoNow()
  pilot.running.workouts.slice(0, 6).forEach((workout, index) => finish(workout, index % 3 !== 2))
  restart.running.workouts.forEach(workout => finish(workout, workout.week_ordinal === 1))
  for (const [index, name, weeksAgo] of [[31, 'Foundation Block', 11], [32, 'Volume Block', 7]] as const) {
    const date = offsetDate(monday, -7 * weeksAgo)
    const previous = makeProgram(author(restart, index, name, date), dateAt(date))
    previous.workouts.forEach(workout => finish(workout, true))
    restart.history.push(previous)
  }
  for (const athlete of [qa, pilot, restart]) {
    athlete.notes = { ...athlete.notes, text: 'Keep warm-ups easy. Check in after the last session of the week.', version: 1, updated_at: dateAt(start) }
  }
  pilot.maxes.push({ id: fixtureId(110), exercise_id: catalog[0].exercise_id, max_type: 'training_max',
    value: 300, unit: 'lb', effective_from: start, same_day_version: 1, source: 'coach_entry',
    source_profile_version: null, source_candidate_id: null, created_at: dateAt(start) })

  const queued = author(pilot, 27, 'Switch QA Nov 17', offsetDate(start, 28))
  pilot.queued = fixtureId(28)
  const successor = makeProgram(queued, dateAt(monday))
  const publication = {
    contract: 'coach-excel-publish/3' as const, request_id: pilot.queued, status: 'pending' as const,
    queue_id: fixtureId(29), queue_version: 1, assignment_id: successor.assignment, revision_id: successor.revisionId,
    remaining: 6, closed_predecessor: false,
  }
  return {
    fixtureVersion: 3,
    libraryTemplates: seedLibraryTemplates(),
    settings: { contract_version: 1, coach: { id: coachAccount.id, display_name: 'Coach (local review)', name_version: 0 },
      workspace: { id: gymId, name: 'Online Coaching (local)', name_version: 0, can_rename: true } },
    athletes: Object.fromEntries([qa, pilot, restart, alpha, draftOnly].map(athlete => [athlete.id, athlete])),
    publications: { [pilot.queued]: { result: publication, athlete: pilot.id, program: successor,
      sourceHash: queued.source_hash, contentHash: queued.source_hash, lastError: null, activatedAt: null } },
    maxReports: [{ report_id: fixtureId(120), source: 'profile', athlete_id: pilot.id, athlete_name: pilot.profile.name,
      lift: 'bench', exercise_id: catalog[2].exercise_id, exercise_name: catalog[2].name, value: 205, unit: 'lb',
      reported_at: dateAt(start), actual_rpe: null, profile_version: 0, workout: null }],
    trackingRequests: [{ request_id: fixtureId(121), athlete_id: qa.id, athlete_name: qa.profile.name,
      assignment_id: qa.running.assignment, logical_exercise_id: fixtureId(122), exercise_name: 'Dumbbell Row',
      status: 'pending', exercise_id: null, review_version: 0, created_at: dateAt(start) }],
    catalog, competition: { squat: catalog[0].exercise_id, bench: catalog[2].exercise_id, deadlift: catalog[4].exercise_id },
    generation: 1, receipts: {},
  }
}
