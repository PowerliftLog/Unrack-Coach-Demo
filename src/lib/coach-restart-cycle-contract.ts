import { exact, integer, uuid } from './coach-excel-beta-contract'

export type CoachCycleRestartInput = {
  request_id: string
  gym: string
  athlete: string
  expected_queue_version: number
  start_on: string
}
export type CoachCycleRestartResult = {
  reset_id: string
  assignment_id: string
  queue_version: number
  start_on: string
}

export function isCoachCycleRestartInput(value: unknown): value is CoachCycleRestartInput {
  if (!exact(value, ['request_id', 'gym', 'athlete', 'expected_queue_version', 'start_on'])
    || ![value.request_id, value.gym, value.athlete].every(uuid)
    || !integer(value.expected_queue_version, 1)
    || typeof value.start_on !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value.start_on)) return false
  const date = new Date(`${value.start_on}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.start_on
}

export function isCoachCycleRestartResult(value: unknown, input: CoachCycleRestartInput): value is CoachCycleRestartResult {
  return exact(value, ['reset_id', 'assignment_id', 'queue_version', 'start_on'])
    && uuid(value.reset_id) && uuid(value.assignment_id)
    && value.queue_version === input.expected_queue_version && value.start_on === input.start_on
}
