import type { createConnectedCoachApi } from '../../lib/coach-api'
import type { Athlete, State } from './model'
import { gymId } from './seed'
import type { CoachExcelNextCycleCell } from '../../lib/coach-excel-next-cycle-api'

export type Body = Record<string, unknown>
export type ApiInput<Key extends keyof ReturnType<typeof createConnectedCoachApi>> =
  Parameters<NonNullable<ReturnType<typeof createConnectedCoachApi>[Key]>>[0]
export type Route = { write: boolean; run(state: State, body: Body, headers: Headers): unknown }

export function route<Input>(run: (state: State, body: Input, headers: Headers) => unknown, write = false): Route {
  return { write, run: (state, body, headers) => {
    const gym = body.gym ?? body.target_gym
    if (gym !== undefined && gym !== gymId) fail(403, 'access_denied')
    return run(state, body as Input, headers)
  } }
}

export function athleteFor(state: State, id: unknown, allowRemoved = false): Athlete {
  const athlete = typeof id === 'string' && Object.hasOwn(state.athletes, id) ? state.athletes[id] : null
  if (!athlete || athlete.erased || (!allowRemoved && athlete.removedAt)) fail(403, 'access_denied')
  return athlete
}

export function athleteRoute<Input>(run: (athlete: Athlete, body: Input, state: State, headers: Headers) => unknown, write = false, allowRemoved = false): Route {
  return route<Body>((state, body, headers) => {
    const athlete = athleteFor(state, body.athlete ?? body.target_athlete ?? body.athlete_id, allowRemoved)
    return run(athlete, body as Input, state, headers)
  }, write)
}

export class RouteError extends Error {
  constructor(readonly status: number, readonly body: { error: string; reason?: string; cell?: CoachExcelNextCycleCell }) { super(body.error) }
}

export function fail(status: number, error: string, reason?: string): never {
  throw new RouteError(status, reason ? { error, reason } : { error })
}
export function expectVersion(actual: unknown, expected: unknown, error: string) {
  if (actual !== expected) fail(409, error)
}

export function page<T, Cursor>(rows: T[], cursor: Cursor | null, size: number, cursorFor: (row: T) => Cursor) {
  const start = cursor == null ? 0 : rows.findIndex(row => JSON.stringify(cursorFor(row)) === JSON.stringify(cursor)) + 1
  const items = rows.slice(start, start + size)
  const has_more = start + items.length < rows.length
  return { items, has_more, next_cursor: has_more ? cursorFor(items.at(-1)!) : null }
}
