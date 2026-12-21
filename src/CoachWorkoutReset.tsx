import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AthleteScheduleWorkout } from './AthleteSchedulePanel'
import { ModalDialog } from './ModalDialog'
import { currentCycleWorkouts } from './lib/athlete-home-data'
import { CoachApiError, type PercentageProgrammingApi } from './lib/coach-api'
import { CoachExcelNextCycleError } from './lib/coach-excel-next-cycle-client'
import { nextCyclePublishInput, type CoachCycleRunningDone, type CoachExcelNextCyclePreviewSummary, type CoachExcelNextCyclePublishInput, type CoachExcelNextCyclePublishResult } from './lib/coach-excel-next-cycle-api'
import type { CoachWorkoutResetApi, WorkoutResetPreview, WorkoutResetScope } from './lib/coach-workout-reset-api'
import './coach-workout-reset.css'

export type WorkoutResetApi = Omit<CoachWorkoutResetApi, 'restartCoachCycleV1'>
  & Partial<Pick<CoachWorkoutResetApi, 'restartCoachCycleV1'>> & Required<Pick<PercentageProgrammingApi, 'getCoachAthleteCalendarV1'>>
type Restart = {
  name: string
  queued: boolean
  load(): Promise<CoachExcelNextCyclePreviewSummary>
  publish(input: CoachExcelNextCyclePublishInput): Promise<CoachExcelNextCyclePublishResult>
  coordinate(action: () => Promise<void>): Promise<void>
  refresh(): Promise<void>
  onRestarted(name: string): Promise<void>
}

type Props = {
  api: WorkoutResetApi
  gym: string
  athlete: string
  athleteName: string
  assignment: string
  weeks: number
  done: CoachCycleRunningDone[]
  restart?: Restart
  onRefresh(): Promise<void>
  onCleared(label: string): Promise<void>
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const weekday = (row: AthleteScheduleWorkout) => weekdays[row.day_ordinal - 1] ?? row.title
const isDone = (row: AthleteScheduleWorkout) => row.state === 'completed' || row.state === 'skipped'
const workoutCount = (count: number) => `${count} workout${count === 1 ? '' : 's'}`
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

type ResetError = { message: string; refresh?: boolean }

function resetError(error: unknown, scope: WorkoutResetScope, athleteName: string, writing = false): ResetError {
  if (!(error instanceof CoachApiError)) return { message: 'Could not check these workouts. Refresh and try again.', refresh: true }
  switch (error.code) {
    case 'workout_reset_in_progress':
      return { message: scope === 'workout'
        ? `${athleteName} is logging this workout now. You can clear it after they finish or skip it.`
        : `${athleteName} is logging a workout in this week now. You can clear the week after they finish or skip it.`, refresh: true }
    case 'workout_reset_stale':
    case 'workout_reset_not_done':
      return { message: error.message, refresh: true }
    case 'workout_reset_retry_busy':
    case 'builder_paused_for_athlete':
    case 'workout_reset_denied':
    case 'workout_reset_input_invalid':
    case 'session_expired':
      return { message: error.message, refresh: error.code === 'workout_reset_retry_busy' }
    default:
      return { message: writing ? 'Could not confirm the clear. Refresh to see the current workouts.' : 'Could not check these workouts. Refresh and try again.', refresh: true }
  }
}

export function CoachWorkoutReset({ disabled, ...props }: Props & { disabled: boolean }) {
  const [menu, setMenu] = useState(false)
  const [scope, setScope] = useState<WorkoutResetScope | 'cycle' | null>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  useEffect(() => {
    if (!menu) return
    const dismiss = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menu])
  function choose(value: WorkoutResetScope | 'cycle') {
    anchor.current?.focus()
    setMenu(false)
    setScope(value)
  }
  return <>
    <div className="cwr-control" ref={menuRef} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false)
    }} onKeyDown={event => {
      if (!menu || event.key !== 'Escape') return
      event.stopPropagation()
      setMenu(false)
      anchor.current?.focus()
    }}>
      <button type="button" className="cwr-trigger" ref={anchor} disabled={disabled} aria-expanded={menu && !disabled}
        aria-controls={menu && !disabled ? menuId : undefined}
        onClick={() => setMenu(value => !value)}>Modify done workouts <span aria-hidden="true">▾</span></button>
      {menu && !disabled && <div className="cwr-menu" id={menuId}>
        <button type="button" onClick={() => choose('workout')}><strong>Clear a workout…</strong><span>Pick a done or skipped day</span></button>
        <button type="button" onClick={() => choose('week')}><strong>Clear a week…</strong><span>Pick a program week</span></button>
        {props.restart && props.api.restartCoachCycleV1 && <button type="button" onClick={() => choose('cycle')}>
          <strong>Restart cycle…</strong><span>Start this program again from Week 1</span>
        </button>}
      </div>}
    </div>
    {scope === 'cycle' && props.restart && props.api.restartCoachCycleV1
      ? <RestartDialog restart={props.restart} write={props.api.restartCoachCycleV1} athleteName={props.athleteName}
        onClose={() => setScope(null)} />
      : scope && scope !== 'cycle' && <ResetDialog {...props} scope={scope} onClose={() => setScope(null)} />}
  </>
}

const queuedRestartMessage = 'A next cycle is already queued. Cancel it first to restart.'
const phoenixDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit',
})
const dayOffset = (date: string, days: number) => {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

function RestartDialog({ restart, write, athleteName, onClose }: {
  restart: Restart
  write: NonNullable<CoachWorkoutResetApi['restartCoachCycleV1']>
  athleteName: string
  onClose(): void
}) {
  const titleId = useId()
  const [today] = useState(() => phoenixDate.format(Date.now()))
  const [review, setReview] = useState<CoachExcelNextCyclePreviewSummary | null>(null)
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const [writing, setWriting] = useState(false)
  const [attempt, setAttempt] = useState<{ input: CoachExcelNextCyclePublishInput; restartId: string }>()
  const inFlight = useRef(false)
  const queueVersion = useRef<number | null>(null)
  const { load } = restart
  const queued = restart.queued && !attempt
  const latest = dayOffset(today, 60)
  const canConfirm = review?.publishable && !queued && !review.expected_pending_id && date >= today && date <= latest

  useEffect(() => {
    if (queued || review) return
    let active = true
    load().then(summary => {
      if (!active) return
      setReview(summary)
      const first = summary.schedule.filter(day => !day.marked_rest)
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0]
      if (!first || !summary.publishable) {
        setError('This worksheet could not be sent. Check the saved cycle and try again.')
        return
      }
      const tomorrow = dayOffset(today, 1)
      const weekday = new Date(`${tomorrow}T00:00:00Z`).getUTCDay()
      setDate(dayOffset(tomorrow, (first.weekday - weekday + 7) % 7))
    }).catch(cause => {
      if (!active) return
      setError(cause instanceof Error ? cause.message : 'Could not load the saved cycle. Try again.')
    })
    return () => { active = false }
  }, [load, queued, review, today])

  function close() {
    if (inFlight.current) return
    onClose()
    if (attempt) void restart.refresh()
  }

  async function confirm() {
    if (!review?.expected_current_assignment || !canConfirm || inFlight.current) return
    inFlight.current = true
    setWriting(true)
    setError('')
    const request = attempt ?? {
      input: { ...nextCyclePublishInput(review, crypto.randomUUID()), restart_assignment: review.expected_current_assignment },
      restartId: crypto.randomUUID(),
    }
    setAttempt(request)
    try {
      await restart.coordinate(async () => {
        if (queueVersion.current === null) {
          const published = await restart.publish(request.input)
          if (published.status !== 'pending') throw new Error('The queued cycle changed. Close the dialog and try again.')
          queueVersion.current = published.queue_version
        }
        await write({ request_id: request.restartId, gym: request.input.gym, athlete: request.input.athlete,
          expected_queue_version: queueVersion.current, start_on: date })
      })
    } catch (cause) {
      if (cause instanceof CoachApiError && cause.code === 'restart_workout_in_progress'
        || cause instanceof CoachExcelNextCycleError && cause.reason === 'RESTART_WORKOUT_IN_PROGRESS') {
        setError(`${athleteName} is logging a workout now. Try again when it's finished.`)
      } else if (cause instanceof CoachApiError && cause.code === 'builder_paused_for_athlete') {
        setError('Restarting is paused for this athlete right now.')
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not confirm the restart. Try again.')
      }
      if (queueVersion.current === null && cause instanceof CoachExcelNextCycleError && cause.code === 'conflict') {
        setAttempt(undefined)
        setReview(null)
        void restart.refresh()
      }
      inFlight.current = false
      setWriting(false)
      return
    }
    onClose()
    await restart.onRestarted(restart.name)
  }

  return <ModalDialog className="dialog cwr-dialog" box labelledBy={titleId} initialFocus="[data-cwr-cancel]" onEscape={close}>
    <h2 id={titleId}>Restart {restart.name} from Week 1?</h2>
    <p>Logged workouts stay in history under the current cycle.</p>
    <label className="cwr-start-date">Start date <input type="date" value={date} min={today} max={latest} disabled={!review || Boolean(attempt)}
      onChange={event => setDate(event.currentTarget.value)} /></label>
    {queued || review?.expected_pending_id ? <p role="status">{queuedRestartMessage}</p>
      : error ? <p role="alert" className="workspace-error">{error}</p>
      : !review ? <p role="status">Checking the saved cycle…</p> : null}
    <div className="dialog-actions">
      <button type="button" className="button outline" data-cwr-cancel disabled={writing} onClick={close}>Cancel</button>
      <button type="button" className="button primary" disabled={!canConfirm || writing} onClick={() => void confirm()}>
        {writing ? 'Restarting…' : 'Restart cycle'}
      </button>
    </div>
  </ModalDialog>
}

function ResetDialog({ api, gym, athlete, athleteName, assignment, weeks, done, scope, onRefresh, onCleared, onClose }: Props & {
  scope: WorkoutResetScope
  onClose(): void
}) {
  const titleId = useId()
  const radioName = useId()
  const [rows, setRows] = useState<AthleteScheduleWorkout[] | null>(null)
  const [selected, setSelected] = useState<string>()
  const [preview, setPreview] = useState<WorkoutResetPreview | null>(null)
  const [error, setError] = useState<ResetError | null>(null)
  const [reload, setReload] = useState(0)
  const [writing, setWriting] = useState(false)
  const writeInFlight = useRef(false)
  const byWeek = new Map<number, AthleteScheduleWorkout[]>()
  for (const row of rows ?? []) {
    const group = byWeek.get(row.week_ordinal) ?? []
    group.push(row)
    byWeek.set(row.week_ordinal, group)
  }
  const workout = rows?.find(row => row.workout_instance_id === selected)
  const target = useMemo(() => workout && {
    gym, athlete, assignment, scope, workout_instance_id: workout.workout_instance_id,
  }, [gym, athlete, assignment, scope, workout])
  const isWeek = scope === 'week'
  const label = workout && (isWeek ? `Week ${workout.week_ordinal}` : `${weekday(workout)}, Week ${workout.week_ordinal}`)
  const { getCoachAthleteCalendarV1, previewWorkoutReset, resetWorkout } = api

  useEffect(() => {
    let active = true
    getCoachAthleteCalendarV1({ target_gym: gym, target_athlete: athlete }).then(({ workouts }) => {
      if (!active) return
      const ordered = currentCycleWorkouts(workouts, assignment)
        .sort((a, b) => (scope === 'week' ? a.week_ordinal - b.week_ordinal : b.week_ordinal - a.week_ordinal)
          || a.day_ordinal - b.day_ordinal)
      const doneRows = ordered.filter(isDone)
      setSelected(id => doneRows.some(row => row.workout_instance_id === id) ? id : doneRows[0]?.workout_instance_id)
      setRows(ordered)
    }).catch(() => {
      if (active) setError({ message: 'Could not load the workouts. Refresh and try again.', refresh: true })
    })
    return () => { active = false }
  }, [getCoachAthleteCalendarV1, gym, athlete, assignment, scope, reload])

  useEffect(() => {
    if (!target) return
    let active = true
    previewWorkoutReset(target).then(value => {
      if (active) setPreview(value)
    }).catch(cause => {
      if (active) setError(resetError(cause, scope, athleteName))
    })
    return () => { active = false }
  }, [previewWorkoutReset, target, scope, athleteName])

  function select(id: string) {
    if (id === selected) return
    setPreview(null)
    setError(null)
    setSelected(id)
  }

  async function refresh() {
    setRows(null)
    setPreview(null)
    setError(null)
    await onRefresh()
    setReload(value => value + 1)
  }

  async function confirm() {
    if (!target || !preview || !label || writeInFlight.current) return
    writeInFlight.current = true
    setWriting(true)
    try {
      await resetWorkout({ ...target, request_id: crypto.randomUUID(), expected_version: preview.expected_version })
    } catch (cause) {
      setPreview(null)
      setError(resetError(cause, scope, athleteName, true))
      writeInFlight.current = false
      setWriting(false)
      return
    }
    await onCleared(label)
    onClose()
  }

  const clearLabel = workout && (isWeek ? `Clear Week ${workout.week_ordinal}` : `Clear W${workout.week_ordinal} ${weekday(workout)}`)
  const counts = preview?.counts
  const doneCount = counts ? counts.done + counts.skipped : 0
  const weekNumbers = Array.from({ length: Math.max(weeks, ...byWeek.keys()) }, (_, index) => index + 1)

  return <ModalDialog className="dialog cwr-dialog" box labelledBy={titleId} initialFocus="[data-cwr-cancel]"
    onEscape={() => { if (!writing) onClose() }}>
    <h2 id={titleId}>Clear a {isWeek ? 'week' : 'workout'} for {athleteName}</h2>
    {rows && (isWeek ? <fieldset className="cwr-week-picker" disabled={writing}>
      <legend>Pick a program week</legend>
      <div>{weekNumbers.map(week => {
        const first = byWeek.get(week)?.find(isDone)
        return <label key={week}>
          <input type="radio" name={radioName} checked={workout?.week_ordinal === week} disabled={!first}
            onChange={() => { if (first) select(first.workout_instance_id) }} />
          <span>W{week}{!first && <small>nothing done</small>}</span>
        </label>
      })}</div>
    </fieldset> : <fieldset className="cwr-day-picker" disabled={writing}>
      <legend>Pick a day</legend>
      {[...byWeek].map(([week, group]) => {
        const visible = group.filter(row => row.state !== 'not_started')
        return visible.length > 0 && <div key={week} role="group" aria-label={`Week ${week}`}>
          <h3>Week {week}</h3>
          {visible.map(row => {
            const logging = row.state === 'in_progress'
            const performed = done.find(day => day.week === week && day.weekday === row.day_ordinal)?.performed_at
            const detail = logging ? `${athleteName} is logging this workout now`
              : [row.state === 'completed' ? 'Completed' : 'Skipped', performed && dateFormat.format(Date.parse(performed))].filter(Boolean).join(' ')
            return <label key={row.workout_instance_id}>
              <input type="radio" name={radioName} checked={selected === row.workout_instance_id}
                disabled={logging} onChange={() => select(row.workout_instance_id)} />
              <span><strong>W{week} {weekday(row)}</strong> · {detail}</span>
            </label>
          })}
        </div>
      })}
    </fieldset>)}
    {error ? <p role="alert" className="workspace-error">{error.message}</p>
      : !rows ? <p role="status">Loading workouts…</p>
      : !workout ? <p>No done or skipped workouts to clear.</p>
      : !counts ? <p role="status">Checking what can be cleared…</p>
      : <div aria-live="polite">
        {isWeek
          ? <p>Clear {label} for {athleteName}? This will clear {counts.done} done, {counts.skipped} skipped ({counts.sets} logged sets). Workouts that haven’t started stay as they are.</p>
          : <p>Clear {label} for {athleteName}? {counts.sets} logged {counts.sets === 1 ? 'set will' : 'sets will'} be removed from their history and your past weights. The workout will show as not done on their phone.</p>}
        <p>If their phone is offline, the clear takes effect when it reconnects. Sets logged offline on {isWeek ? 'the cleared days' : 'that day'} will be lost. This can’t be undone.</p>
      </div>}
    <div className="dialog-actions">
      <button type="button" className="button outline" data-cwr-cancel disabled={writing} onClick={onClose}>Cancel</button>
      {error?.refresh && <button type="button" className="button outline" onClick={() => void refresh()}>Refresh workouts</button>}
      <button type="button" className="button primary danger" disabled={!preview || writing} onClick={() => void confirm()}>
        {writing ? 'Clearing…' : clearLabel ? isWeek && doneCount ? `${clearLabel} (${workoutCount(doneCount)})` : clearLabel : isWeek ? 'Clear week' : 'Clear workout'}
      </button>
    </div>
  </ModalDialog>
}
