import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AthleteScheduleWorkout } from './AthleteSchedulePanel'
import { ModalDialog } from './ModalDialog'
import { currentCycleWorkouts } from './lib/athlete-home-data'
import { CoachApiError, type PercentageProgrammingApi } from './lib/coach-api'
import type { CoachCycleRunningDone } from './lib/coach-excel-next-cycle-api'
import type { CoachWorkoutResetApi, WorkoutResetPreview, WorkoutResetScope } from './lib/coach-workout-reset-api'
import './coach-workout-reset.css'

export type WorkoutResetApi = CoachWorkoutResetApi & Required<Pick<PercentageProgrammingApi, 'getCoachAthleteCalendarV1'>>
type Props = {
  api: WorkoutResetApi
  gym: string
  athlete: string
  athleteName: string
  assignment: string
  weeks: number
  done: CoachCycleRunningDone[]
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
  const [scope, setScope] = useState<WorkoutResetScope | null>(null)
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
  function choose(value: WorkoutResetScope) {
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
        {/* TODO: Add Restart cycle when the server supports it. */}
      </div>}
    </div>
    {scope && <ResetDialog {...props} scope={scope} onClose={() => setScope(null)} />}
  </>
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
