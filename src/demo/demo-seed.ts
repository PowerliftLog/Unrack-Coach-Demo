import type { Intake } from '../lib/coach-sheet-layout'
import { localToday } from '../lib/local-date'
import type { Athlete, Program, State } from '../review/live-fake/model'
import {
  coachAccount, dateAt, draftRecord, fixtureId, gymId, makeAthlete, makeLibraryTemplate,
  makeProgram, makeSource, offsetDate,
} from '../review/live-fake/seed'

export const demoAthleteIds = {
  maya: fixtureId(211), marcus: fixtureId(212), sara: fixtureId(213),
  devon: fixtureId(214), jordan: fixtureId(215),
}
export const demoQueueRequest = fixtureId(228)

export function demoWeek(today: string) {
  return offsetDate(today, -((new Date(dateAt(today)).getUTCDay() + 6) % 7))
}

const threeDays: Intake['days'] = ['Monday', 'Wednesday', 'Friday']
const fourDays: Intake['days'] = ['Monday', 'Tuesday', 'Thursday', 'Saturday']
const strength = [['Squat', 'Romanian Deadlift'], ['Bench Press', 'Dumbbell Row'], ['Deadlift', 'Split Squat']]
const benchFocus = [['Bench Press', 'Dumbbell Row'], ['Squat', 'Romanian Deadlift'], ['Paused Bench Press', 'Lat Pulldown'], ['Deadlift', 'Split Squat']]

function source(client: string, name: string, start: string, loads: number[][], exercises = strength) {
  return makeSource({ client, name, start, weeks: 4, days: exercises.length === 4 ? fourDays : threeDays, unit: 'lb' }, {
    exercises,
    prescription(lane, accessory, week) {
      const load = loads[lane][Number(accessory)] + (week - 1) * (accessory ? 2.5 : 5)
      return `${accessory ? '3x8' : '3x5'} @ ${load}`
    },
  })
}

export function seedDemoState(today = localToday()): State {
  const monday = demoWeek(today)
  const start = offsetDate(monday, -14)
  const next = offsetDate(monday, 14)
  const maya = makeAthlete(demoAthleteIds.maya, 'Maya Chen', dateAt(start))
  const marcus = makeAthlete(demoAthleteIds.marcus, 'Marcus Reed', dateAt(start))
  const sara = makeAthlete(demoAthleteIds.sara, 'Sara Flores', dateAt(offsetDate(monday, -84)))
  const devon = makeAthlete(demoAthleteIds.devon, 'Devon Price', dateAt(start))
  const jordan = makeAthlete(demoAthleteIds.jordan, 'Jordan Blake')

  function author(athlete: Athlete, n: number, name: string, date: string, loads: number[][], exercises?: string[][]) {
    const id = fixtureId(n)
    return athlete.drafts[id] = draftRecord(athlete.id, id, source(athlete.id, name, date, loads, exercises))
  }

  function logWorkouts(program: Program, notes: Record<number, string> = {}, skip?: number) {
    program.workouts.forEach((workout, index) => {
      if (!workout.scheduled_date || workout.scheduled_date >= today) return
      workout.state = index === skip ? 'skipped' : 'completed'
      workout.logged = index !== skip
      workout.performedAt = workout.updated_at = dateAt(workout.scheduled_date)
      workout.note = notes[index] ?? null
    })
  }

  maya.running = makeProgram(author(maya, 221, 'Strength Block', start, [[185, 115], [115, 35], [225, 30]]), dateAt(start))
  logWorkouts(maya.running, { 0: 'Squats felt steady after a longer warm-up.', 4: 'Last bench set moved well.' }, 2)
  author(maya, 224, 'Peak Block', next, [[200, 125], [125, 40], [240, 35]])
  maya.notes = { ...maya.notes, text: 'Keep the first squat set conservative. Check in after Friday deadlifts.', version: 1, updated_at: dateAt(start) }

  marcus.running = makeProgram(author(marcus, 222, 'Bench Focus', start, [[205, 65], [255, 155], [185, 95], [315, 45]], benchFocus), dateAt(start))
  logWorkouts(marcus.running)
  const queued = author(marcus, 227, 'Bench Intensification', next, [[220, 70], [270, 165], [200, 105], [330, 50]], benchFocus)
  const successor = makeProgram(queued, dateAt(monday))
  marcus.queued = demoQueueRequest

  for (const [id, name, weeksAgo, increase] of [
    [231, 'Technique Base', 12, 0], [232, 'Volume Build', 8, 10], [233, 'Strength Build', 4, 20],
  ] as const) {
    const date = offsetDate(monday, -7 * weeksAgo)
    const completed = author(sara, id, name, date, [[135 + increase, 85], [85 + increase, 25], [170 + increase, 25]])
    const program = makeProgram(completed, dateAt(date))
    logWorkouts(program)
    sara.history.push(program)
    // Finished cycles aren't drafts: left in place, the roster would show Sara as having three.
    delete sara.drafts[completed.draft_id]
  }
  // A cycle must start on its first training day, or Coach refuses to publish it.
  author(devon, 230, 'First Strength Cycle', offsetDate(monday, 7), [[95, 65], [75, 20], [135, 20]])

  const catalog = [...new Set([...strength.flat(), ...benchFocus.flat()])]
    .map((name, index) => ({ exercise_id: fixtureId(250 + index), name }))
  const exerciseId = (name: string) => catalog.find(exercise => exercise.name === name)!.exercise_id
  maya.maxes.push({ id: fixtureId(240), exercise_id: exerciseId('Squat'), max_type: 'training_max',
    value: 255, unit: 'lb', effective_from: start, same_day_version: 1, source: 'coach_entry',
    source_profile_version: null, source_candidate_id: null, created_at: dateAt(start) })

  const templates = [
    makeLibraryTemplate(fixtureId(270), source('', '3-Day Strength Base', monday, [[165, 105], [105, 30], [195, 30]])),
    makeLibraryTemplate(fixtureId(271), source('', '4-Day Powerlifting', monday, [[145, 40], [200, 125], [125, 70], [235, 35]], benchFocus)),
  ]

  return {
    fixtureVersion: 3, generation: 1, receipts: {},
    libraryTemplates: Object.fromEntries(templates.map(template => [template.template_id, template])),
    settings: { contract_version: 1, coach: { id: coachAccount.id, display_name: 'Demo Coach', name_version: 0 },
      workspace: { id: gymId, name: 'Demo Strength Co.', name_version: 0, can_rename: true } },
    athletes: Object.fromEntries([maya, marcus, sara, devon, jordan].map(athlete => [athlete.id, athlete])),
    publications: { [demoQueueRequest]: { athlete: marcus.id, program: successor, lastError: null, activatedAt: null,
      sourceHash: queued.source_hash, contentHash: queued.source_hash,
      result: { contract: 'coach-excel-publish/3', request_id: demoQueueRequest, status: 'pending',
        queue_id: fixtureId(229), queue_version: 1, assignment_id: successor.assignment, revision_id: successor.revisionId,
        remaining: marcus.running.workouts.filter(workout => workout.state === 'not_started').length, closed_predecessor: false } } },
    maxReports: [{ report_id: fixtureId(241), source: 'profile', athlete_id: marcus.id, athlete_name: marcus.profile.name,
      lift: 'bench', exercise_id: exerciseId('Bench Press'), exercise_name: 'Bench Press', value: 275, unit: 'lb',
      reported_at: dateAt(start), actual_rpe: null, profile_version: 0, workout: null }],
    trackingRequests: [{ request_id: fixtureId(242), athlete_id: maya.id, athlete_name: maya.profile.name,
      assignment_id: maya.running.assignment, logical_exercise_id: fixtureId(243), exercise_name: 'Dumbbell Row',
      status: 'pending', exercise_id: null, review_version: 0, created_at: dateAt(start) }],
    catalog, competition: { squat: exerciseId('Squat'), bench: exerciseId('Bench Press'), deadlift: exerciseId('Deadlift') },
  }
}
