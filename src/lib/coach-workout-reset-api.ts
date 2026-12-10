import { isCoachCycleRestartInput, isCoachCycleRestartResult, type CoachCycleRestartInput, type CoachCycleRestartResult } from './coach-restart-cycle-contract'
import { CoachApiError, type Phase4Route } from './coach-api'
import { exact, integer, uuid } from './coach-excel-beta-contract'

export type WorkoutResetScope = 'workout' | 'week'

export type WorkoutResetTarget = {
  gym: string
  athlete: string
  assignment: string
  scope: WorkoutResetScope
  workout_instance_id: string
}

type WorkoutResetSummary = {
  scope: WorkoutResetScope
  instance_ids: string[]
  counts: { sets: number; done: number; skipped: number }
}

export type WorkoutResetPreview = WorkoutResetSummary & { expected_version: string }
type WorkoutResetResult = WorkoutResetSummary & { reset_id: string; new_receipt_ids: string[] }

export const workoutResetErrorMessages = {
  workout_reset_in_progress: 'A workout is being logged now. Try again after it is finished or skipped.',
  workout_reset_not_done: 'There are no done or skipped workouts to clear here.',
  workout_reset_stale: 'The workouts changed. Refresh to review what can be cleared.',
  workout_reset_denied: 'You no longer have access to clear these workouts.',
  workout_reset_input_invalid: 'This workout could not be cleared. Refresh and choose it again.',
  workout_reset_retry_busy: 'The workouts are busy. Try again in a moment.',
  restart_workout_in_progress: 'A workout is being logged now. Try again when it is finished.',
  restart_queue_stale: 'The current or queued cycle changed. Refresh and try again.',
  restart_request_reused: 'This restart request changed. Close the dialog and try again.',
  restart_access_denied: 'You no longer have access to restart this cycle.',
  restart_input_invalid: 'Pick a start date between today and 60 days from now.',
  restart_retry_busy: 'The cycle is busy. Try again in a moment.',
  builder_paused_for_athlete: 'Clearing workouts is paused for this athlete right now.',
}

const trustedErrors = {
  400: ['workout_reset_input_invalid'],
  403: ['workout_reset_denied'],
  409: ['workout_reset_in_progress', 'workout_reset_not_done', 'workout_reset_stale'],
  503: ['workout_reset_retry_busy', 'builder_paused_for_athlete'],
} satisfies Phase4Route<unknown>['trustedErrors']

function hasSummary(value: Record<string, unknown>, target: WorkoutResetTarget): boolean {
  const { scope, instance_ids: ids, counts } = value
  return scope === target.scope && Array.isArray(ids) && ids.length > 0 && ids.every(uuid)
    && new Set(ids).size === ids.length
    && (scope === 'week' || (ids.length === 1 && ids[0] === target.workout_instance_id))
    && exact(counts, ['sets', 'done', 'skipped'])
    && integer(counts.sets, 0) && integer(counts.done, 0) && integer(counts.skipped, 0)
    && counts.done + counts.skipped === ids.length
}

export function createCoachWorkoutResetApi(post: <Result>(path: string, body: object, route: Phase4Route<Result>) => Promise<Result>) {
  const limits = { requestMaximum: 4096, resultMaximum: 16_384, trustedErrors }
  return {
    restartCoachCycleV1: async (input: CoachCycleRestartInput) => {
      if (!isCoachCycleRestartInput(input)) throw new CoachApiError('restart_input_invalid', 400)
      return post('/api/coach-restart-cycle-v1', input, {
        ...limits,
        trustedErrors: {
          400: ['restart_input_invalid'],
          403: ['restart_access_denied'],
          409: ['restart_workout_in_progress', 'restart_queue_stale', 'restart_request_reused'],
          503: ['restart_retry_busy', 'builder_paused_for_athlete'],
        },
        decode: (value): value is CoachCycleRestartResult => isCoachCycleRestartResult(value, input),
      })
    },
    previewWorkoutReset: (target: WorkoutResetTarget) => post('/api/coach-workout-reset-preview-v1', target, {
      ...limits,
      decode: (value): value is WorkoutResetPreview => exact(value, ['scope', 'instance_ids', 'counts', 'expected_version'])
        && hasSummary(value, target) && typeof value.expected_version === 'string' && /^\d{1,19}$/.test(value.expected_version),
    }),
    resetWorkout: (input: WorkoutResetTarget & { request_id: string; expected_version: string }) => post('/api/coach-workout-reset-v1', input, {
      ...limits,
      decode: (value): value is WorkoutResetResult => exact(value, ['scope', 'instance_ids', 'counts', 'reset_id', 'new_receipt_ids'])
        && hasSummary(value, input) && uuid(value.reset_id)
        && Array.isArray(value.new_receipt_ids) && value.new_receipt_ids.every(uuid),
    }),
  }
}

export type CoachWorkoutResetApi = ReturnType<typeof createCoachWorkoutResetApi>
