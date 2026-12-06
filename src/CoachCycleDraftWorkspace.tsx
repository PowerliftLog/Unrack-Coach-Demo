import { CoachLibraryTemplateError, type CoachLibraryTemplateApi, type CoachLibraryTemplateRecord, type CoachLibraryTemplateSaveInput } from './lib/coach-library-template-api'
import CoachExcelNextCyclePreview, { type NextCycleActions, type NextCycleSent, type NextCycleWork } from './CoachExcelNextCyclePreview'
import { readNextCycleRecovery, nextCycleRecoveryKey } from './coach-excel-next-cycle-recovery'
import { coachExcelBetaPublicationRecoveryKey, readCoachExcelBetaPublicationRecovery, COACH_EXCEL_BETA_RECOVERY_CHANGED } from './coach-excel-publication-recovery'
import type { createCoachExcelPublishApi } from './lib/coach-excel-publish-api'
import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import type { Sheet } from '@fortune-sheet/core'
import CoachSheetEditorProof, { nameStarts, validStructure, type CoachSheetActions, type CoachSheetDraft, type CoachSheetToolbarState } from './review/CoachSheetEditorProof'
import CoachCycleServerPreview from './CoachCycleServerPreview'
import CoachExcelBetaSavedDraftPreview from './CoachExcelBetaSavedDraftPreview'
import CoachExcelSavedDraftPreview from './CoachExcelSavedDraftPreview'
import type { createCoachExcelPreviewApi } from './lib/coach-excel-preview-api'
import CoachCycleV2Review, { type CoachCycleV2ReviewProps } from './CoachCycleV2Review'
import CoachCycleV2Publish from './CoachCycleV2Publish'
import { readBrowserCoachCyclePendingV2Scope } from './lib/coach-cycle-pending-v2'
import type { createCoachCyclePreviewV2Api } from './lib/coach-cycle-preview-v2-api'
import { CoachCycleDraftError, isCoachCycleDraftSource, type createCoachCycleDraftApi, type CoachCycleDraftRecord, type CoachCycleDraftSaveInput, type CoachCycleDraftSummary } from './lib/coach-cycle-draft-api'
import { copyCoachCycleTemplate, extractCoachCycleTemplate } from './lib/coach-cycle-template'
import { CoachCycleLibraryDrawer, nextMondayIso, type ErasedAthleteDraftApi } from './CoachCycleLibrary'
import { CoachCycleTemplateError, type createCoachCycleTemplateApi, type CoachCycleTemplateCreateInput, type CoachCycleTemplateDeleteInput, type CoachCycleTemplateSummary } from './lib/coach-cycle-template-api'
import { CoachCyclePublishError, type createCoachCyclePublishApi, type CoachCyclePublishPreview, type CoachCyclePublishSource } from './lib/coach-cycle-publish-api'
import ExercisePastPerformance, { type AthleteHistoryState } from './ExercisePastPerformance'
import type { AthleteTrackingV1, CoachExerciseHistoryV1, PercentageProgrammingApi, SaveProgrammingMaxV1Input } from './lib/coach-api'
import { createPercentMaxResolver, type PercentMaxResolver } from './lib/coach-percent-resolution'
import { localToday } from './lib/local-date'
import { CoachConvertPercentDialog, type PercentConversionRequest } from './CoachConvertPercentDialog'
import { CoachExcelNextCycleError } from './lib/coach-excel-next-cycle-client'
import type { CoachCycleRunningState, CoachCycleRunningUpdateInput } from './lib/coach-excel-next-cycle-api'
import { useConfirm } from './ConfirmDialog'
import { ModalDialog } from './ModalDialog'
import { CoachWorkoutReset, type WorkoutResetApi } from './CoachWorkoutReset'
import { CoachBuilderToolbar } from './CoachBuilderToolbar'
import { CoachCycleStrip, classifyCycles, runningCycleProgress, type CycleDraft, type CycleSelection } from './CoachCycleStrip'
import { queuedDraftId, type Queued } from './lib/cycle-send-state'
import './coach-cycle-draft-workspace.css'

export type CoachExcelBetaReview = {
  nextCycleApi?: import('./lib/coach-excel-next-cycle-client').CoachExcelNextCycleApi
  gateEpoch: number
  previewApi: ReturnType<typeof import('./lib/coach-excel-beta-preview-api').createCoachExcelBetaPreviewApi>
  publishApi: ReturnType<typeof import('./lib/coach-excel-beta-publish-api').createCoachExcelBetaPublishApi>
}
export type CoachCycleDraftWorkspaceProps = {
  excelBetaReview?: CoachExcelBetaReview | null
  workoutResetApi?: WorkoutResetApi
  api: ReturnType<typeof createCoachCycleDraftApi>
  excelPublishApi?: ReturnType<typeof createCoachExcelPublishApi> | null
  excelPreviewApi?: ReturnType<typeof createCoachExcelPreviewApi> | null
  templateApi?: ReturnType<typeof createCoachCycleTemplateApi> | null
  publishPreviewApi?: Pick<ReturnType<typeof createCoachCyclePublishApi>, 'preview'> | null
  commitV2Api?: ReturnType<typeof import('./lib/coach-cycle-commit-v2-api').createCoachCycleCommitV2Api> | null
  openPending?: CoachCycleV2ReviewProps['openPending']
  previewV2Api?: ReturnType<typeof createCoachCyclePreviewV2Api> | null
  previewV2AdmissionVersion?: number | null
  ownerSubject?: string
  gym: string
  athlete: string
  athleteName: string
  onConnectApp?: () => void
  currentProgram?: { id: string; name: string; startOn?: string | null; endOn?: string | null } | null
  /** Read each listed draft once to show its cycle name, weeks and start date in the cycle picker. */
  draftNames?: boolean
  /** Open the newest saved cycle (or new-cycle settings) as soon as the builder loads. */
  autoOpen?: boolean
  /** Open the saved sheet behind the client's active program (matched by cycle name and start date) instead. */
  openProgram?: { name: string; startOn?: string | null } | null
  /** Clients whose saved cycles appear in the Library (copy any cycle to this athlete). */
  libraryTemplateApi?: CoachLibraryTemplateApi | null
  onEditLibraryTemplate?(record: CoachLibraryTemplateRecord): void
  libraryClients?: { id: string; name: string }[]
  /** The connected Coach API is already supplied here for the cycle library. */
  erasedAthleteDraftApi?: ErasedAthleteDraftApi
  /** Athlete's recent sessions for the builder's past-performance reference (read-only). */
  athleteHistory?: (input: { target_gym: string; target_athlete: string }) => Promise<CoachExerciseHistoryV1>
  getProgrammingMaxesV1?: PercentageProgrammingApi['getProgrammingMaxesV1']
  saveProgrammingMaxV1?: PercentageProgrammingApi['saveProgrammingMaxV1']
  getAthleteTrackingV1?: PercentageProgrammingApi['getAthleteTrackingV1']
  layout?: 'two-screen'
  today: string
  initialDraftId?: string
  navigationRef?: Ref<CoachBuilderNavigation>
  onBack(): void
}
type OpenDraft = { id: string; revision: number; initial?: CoachSheetDraft; saved?: string; sourceHash?: string; savedAt?: string; mount: number; completed?: { day: string; week: number }[]; previous?: CoachCycleDraftRecord }
export type CoachBuilderNavigation = { canLeave(): boolean; requestLeave(): Promise<boolean> }
type Decision = 'stay' | 'continue' | 'save'
type BuilderDialog = { title: string; body: string; proceed: string; save?: boolean }

function useBuilderDialog() {
  const [dialog, setDialog] = useState<BuilderDialog | null>(null)
  const resolve = useRef<((answer: Decision) => void) | null>(null)
  const titleId = useId()
  const bodyId = useId()
  useEffect(() => () => { resolve.current?.('stay'); resolve.current = null }, [])

  function ask(details: BuilderDialog) {
    if (resolve.current) return Promise.resolve<Decision>('stay')
    return new Promise<Decision>(answer => { resolve.current = answer; setDialog(details) })
  }
  function answer(value: Decision) {
    const finish = resolve.current
    resolve.current = null
    setDialog(null)
    finish?.(value)
  }

  const modal = dialog && <ModalDialog key={dialog.title} className="dialog ccb-confirm" box labelledBy={titleId} describedBy={bodyId}
    onEscape={() => answer('stay')} onBackdropClick={() => answer('stay')} initialFocus={dialog.save ? '[data-save-and-leave]' : undefined}>
      <h2 id={titleId}>{dialog.title}</h2>
      <p id={bodyId}>{dialog.body}</p>
      <div className="dialog-actions">
        <button type="button" className="button outline" onClick={() => answer('stay')}>Stay</button>
        <button type="button" className={dialog.save ? 'button outline' : 'button primary'} onClick={() => answer('continue')}>{dialog.proceed}</button>
        {dialog.save && <button type="button" className="button primary" data-save-and-leave onClick={() => answer('save')}>Save and leave</button>}
      </div>
  </ModalDialog>
  return { ask, modal }
}

function useBuilderBeforeUnload(shouldWarn: () => boolean) {
  const shouldWarnRef = useRef(shouldWarn)
  shouldWarnRef.current = shouldWarn
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!shouldWarnRef.current()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
}
type Running = Extract<CoachCycleRunningState, { linked: true }>
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dayName = (weekday: number) => WEEKDAY_NAMES[weekday - 1] ?? `Day ${weekday}`
const dayLabel = (item: { week: number; weekday: number }) => `Week ${item.week} ${dayName(item.weekday).slice(0, 3)}`
/** Done workouts of a running program as the editor's read-only rows. */
export const runningCompleted = (state: Running) => state.done.map(item => ({ day: dayName(item.weekday), week: item.week }))
const RUNNING_MESSAGES: Record<string, string> = {
  RUNNING_UPDATE_DONE_CHANGED: 'The athlete finished or started another workout since this sheet was opened. Its rows are now locked. Check the sheet and publish again.',
  RUNNING_UPDATE_WORKOUT_STARTED: 'The athlete started a workout while this was publishing. Nothing changed. Check the sheet and publish again.',
  RUNNING_UPDATE_EARLIER_OPEN_DAY_CHANGED: 'A change is on a workout dated before one the athlete already did. Only workouts after the last done one can change. Undo that change, or move it to a later week.',
  RUNNING_UPDATE_SCHEDULE_CHANGED: 'Start date, training days, unit and number of weeks can’t change on a running program. Put them back, or build a new cycle instead.',
  RUNNING_UPDATE_DRAFT_STALE: 'The saved sheet changed. Reload it and publish again.',
  RUNNING_UPDATE_NOT_RUNNING: 'This program is no longer the athlete’s active program. Nothing changed.',
  RUNNING_UPDATE_NO_WORKOUT_TO_DELIVER: 'There is no workout left to update. Nothing changed.',
  RUNNING_UPDATE_AUTHORITY_CHANGED: 'Your access to this client changed. Nothing changed.',
  RUNNING_UPDATE_ENGINE_REFUSED: 'The update could not be applied safely. Nothing changed. Reload the sheet and try again.',
  RUNNING_UPDATE_REQUEST_REUSED: 'This update request was already used for different edits. Publish again.',
}
// JSONB object key order is immaterial; array order remains significant.
const snapshot = (value: unknown): string => JSON.stringify(value, (_key, item: unknown) =>
  item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)
async function saveVerifiedDraft(api: CoachCycleDraftWorkspaceProps['api'], request: CoachCycleDraftSaveInput) {
  const receipt = await api.save(request)
  // A replay receipt may describe a revision that has since changed or been deleted.
  const record = await api.read({ gym: request.gym, athlete: request.athlete, draft: request.draft })
  if (record.revision !== receipt.revision || snapshot(record.source) !== snapshot(request.source)) throw new CoachCycleDraftError('revision_conflict')
  return record
}
const editorSource = (record: CoachCycleDraftRecord): CoachSheetDraft => ({ ...record.source, sheets: record.source.sheets as Sheet[] })

const BUILDER_AUTOSAVE_DELAY = 1500
const ACTIVE_SHEET_SEARCH_LIMIT = 30
// Per-week exercise names (build plan item 4); the server compile accepts `switches` since Nov 17.
const EXERCISE_BY_WEEK = true
/** The saved sheet behind a published program: same cycle name and start date; a name-only match is the fallback. */
export function matchActiveSheet(drafts: { id: string; intake: { name: string; start: string } }[], program: { name: string; startOn?: string | null }): { id: string; exact: boolean } | null {
  const name = program.name.trim().toLowerCase()
  const named = drafts.filter(draft => draft.intake.name.trim().toLowerCase() === name)
  const exact = program.startOn ? named.find(draft => draft.intake.start === program.startOn) : undefined
  if (exact) return { id: exact.id, exact: true }
  return named[0] ? { id: named[0].id, exact: false } : null
}

export function CoachBuilderStart({ api, gym, clients, onStarted, navigationRef, libraryTemplateApi, onCreateTemplate, onEditTemplate, erasedApi }: {
  api: CoachCycleDraftWorkspaceProps['api']
  gym: string
  clients: { id: string; name: string }[]
  onStarted(record: CoachCycleDraftRecord): void
  libraryTemplateApi?: CoachLibraryTemplateApi | null
  onCreateTemplate?(draft: CoachSheetDraft): void
  onEditTemplate?(record: CoachLibraryTemplateRecord): void
  erasedApi?: ErasedAthleteDraftApi
  navigationRef: Ref<CoachBuilderNavigation>
}) {
  const pending = useRef<CoachCycleDraftSaveInput | null>(null)
  const inFlight = useRef(false)
  const alive = useRef(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [library, setLibrary] = useState(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const { ask, modal } = useBuilderDialog()
  useBuilderBeforeUnload(() => Boolean(pending.current))
  useImperativeHandle(navigationRef, () => ({
    canLeave: () => !inFlight.current && !pending.current,
    requestLeave: async () => !inFlight.current && (!pending.current || await ask({
      title: 'Leave this setup?', body: 'The unconfirmed draft may already be stored. You can stay and retry the same save.',
      proceed: 'Leave setup',
    }) === 'continue'),
  }))

  async function submit(request: CoachCycleDraftSaveInput) {
    if (inFlight.current) return
    pending.current = request
    inFlight.current = true
    setSaving(true)
    setMessage('')
    try {
      const record = await saveVerifiedDraft(api, request)
      if (!alive.current) return
      pending.current = null
      onStarted(record)
    } catch (error) {
      if (!alive.current) return
      if (error instanceof CoachCycleDraftError && !['network', 'unavailable', 'retryable'].includes(error.code)) {
        pending.current = null
      }
      const reason = error instanceof CoachCycleDraftError ? `${error.message} ` : ''
      setMessage(pending.current ? `${reason}The draft could not be confirmed. Retry the same save.` : `${reason}The draft could not be created.`)
    } finally {
      inFlight.current = false
      if (alive.current) setSaving(false)
    }
  }

  return <section className="ccb-start" aria-label="Build Workouts start">
    <header className="ccd-drawer-head"><h1>New draft</h1>
      {libraryTemplateApi && <button type="button" disabled={Boolean(pending.current)} onClick={() => setLibrary(true)}>Library</button>}
    </header>
    <CoachSheetEditorProof layout="two-screen" localPersistence={false} clientOptions={clients} libraryTemplates={Boolean(libraryTemplateApi)} intakeDisabled={Boolean(pending.current)}
      onBuildDraft={draft => {
        const source: unknown = JSON.parse(snapshot(draft))
        if (pending.current) return
        if (libraryTemplateApi && draft.intake.client === '' && isCoachCycleDraftSource(source)) {
          onCreateTemplate?.({ ...source, sheets: source.sheets as Sheet[] })
          return
        }
        if (!isCoachCycleDraftSource(source) || !clients.some(client => client.id === source.intake.client)) {
          setMessage('Choose a client and check the cycle setup before creating the draft.')
          return
        }
        void submit({ gym, athlete: source.intake.client, draft: crypto.randomUUID(), request_id: crypto.randomUUID(), expected_revision: 0, source })
      }} />
    {library && <CoachCycleLibraryDrawer api={api} erasedApi={erasedApi} gym={gym} clients={clients}
      libraryTemplateApi={libraryTemplateApi} onEditTemplate={onEditTemplate} onClose={() => setLibrary(false)} />}
    {modal}
    {saving && <p role="status">Creating draft…</p>}
    {message && <p role="alert">{message}</p>}
    {!saving && pending.current && <button className="button outline" onClick={() => { if (pending.current) void submit(pending.current) }}>Retry unconfirmed save</button>}
  </section>
}

export type OpenLibraryTemplate = {
  id: string; initial: CoachSheetDraft; revision: number; savedAt?: string
}

export function CoachLibraryTemplateWorkspace({ api, draftApi, template, gym, clients, erasedApi, navigationRef, onEdit, onDeleted }: {
  api: CoachLibraryTemplateApi
  draftApi: CoachCycleDraftWorkspaceProps['api']
  template: OpenLibraryTemplate
  gym: string
  clients: { id: string; name: string }[]
  erasedApi?: ErasedAthleteDraftApi
  navigationRef: Ref<CoachBuilderNavigation>
  onEdit(record: CoachLibraryTemplateRecord): void
  onDeleted(): void
}) {
  const [name, setName] = useState(template.initial.intake.name)
  const [savedAt, setSavedAt] = useState(template.savedAt)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [editVersion, setEditVersion] = useState(0)
  const [toolbarState, setToolbarState] = useState<CoachSheetToolbarState | null>(null)
  const [library, setLibrary] = useState(false)
  const sheet = useRef<CoachSheetActions>(null)
  const alive = useRef(false)
  const latest = useRef(snapshot(template.initial))
  const saved = useRef({ snapshot: template.revision ? latest.current : '', revision: template.revision })
  const pending = useRef<CoachLibraryTemplateSaveInput | null>(null)
  const inFlight = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { ask, modal } = useBuilderDialog()
  const dirty = () => latest.current !== saved.current.snapshot || Boolean(pending.current)
  useBuilderBeforeUnload(dirty)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  function flushAutosave(drain = true): Promise<boolean> {
    clearTimeout(timer.current)
    if (inFlight.current) return drain ? inFlight.current.then(ok => ok && flushAutosave()) : inFlight.current
    if (!dirty()) return Promise.resolve(true)
    const save = async () => {
      setSaving(true)
      try {
        do {
          let request = pending.current
          if (!request) {
            const source: unknown = JSON.parse(latest.current)
            if (!isCoachCycleDraftSource(source)) throw new CoachLibraryTemplateError('invalid')
            request = { gym, template: template.id, source, name: source.intake.name,
              expected_revision: saved.current.revision, request_id: crypto.randomUUID() }
            pending.current = request
          }
          const receipt = await api.save(request)
          if (!alive.current) return false
          const current = await api.read({ gym, template: template.id })
          if (!alive.current) return false
          const requestedSource = snapshot(request.source)
          if (current.revision !== receipt.revision || current.source_hash !== receipt.source_hash || snapshot(current.source) !== requestedSource) {
            throw new CoachLibraryTemplateError('revision_conflict')
          }
          saved.current = { revision: current.revision, snapshot: requestedSource }
          pending.current = null
          setSavedAt(current.updated_at)
        } while (drain && dirty())
        setFailure(null)
        return true
      } catch (error) {
        if (!alive.current) return false
        if (error instanceof CoachLibraryTemplateError && !['network', 'unavailable', 'retryable', 'session_expired'].includes(error.code)) pending.current = null
        setFailure(error instanceof CoachLibraryTemplateError ? error.message : 'Try again in a moment.')
        return false
      } finally {
        if (alive.current) setSaving(false)
      }
    }
    inFlight.current = save().finally(() => { inFlight.current = null })
    return inFlight.current
  }

  useEffect(() => {
    if (saving || failure || library || !dirty()) return
    timer.current = setTimeout(() => { void flushAutosave(false) }, BUILDER_AUTOSAVE_DELAY)
    return () => clearTimeout(timer.current)
  }, [saving, failure, library, editVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(navigationRef, () => ({
    canLeave: () => !dirty(),
    requestLeave: async () => {
      if (!failure && await flushAutosave()) return true
      return alive.current && await ask({
        title: 'Leave with unsaved template changes?',
        body: 'You can stay and retry the save.',
        proceed: 'Leave template',
      }) === 'continue'
    },
  }))

  function draftChanged(draft: CoachSheetDraft) {
    const next = snapshot(draft)
    if (latest.current === next) return
    latest.current = next
    setName(draft.intake.name)
    setEditVersion(version => version + 1)
  }

  async function openLibrary() {
    if (inFlight.current || !failure) await flushAutosave()
    if (alive.current) setLibrary(true)
  }

  return <section className="ccd-workspace ccd-two-screen" aria-label="Library template editor">
    <header className="ccb-header"><div><p className="ccd-crumb">Library template</p><h1>{name}</h1></div></header>
    <CoachBuilderToolbar sheet={sheet} state={toolbarState} templateMode busy={false}
      savedAt={savedAt} autosaving={saving || !failure && dirty()} saveFailed={Boolean(failure)}
      onRetrySave={() => void flushAutosave()} onLibrary={() => void openLibrary()} />
    {failure && <p role="alert" className="ccd-toolbar-notice">{failure}</p>}
    <CoachSheetEditorProof initialDraft={template.initial} cycleId={template.id} layout="two-screen" templateMode
      localPersistence={false} serverClean={!dirty()} toolbarRef={sheet} onToolbarState={setToolbarState}
      onDraftChange={draftChanged} onSaveDraft={async draft => { draftChanged(draft); if (!await flushAutosave()) throw new Error('Template save failed') }}
      onFlushAutosave={flushAutosave} exerciseByWeek={EXERCISE_BY_WEEK} />
    {modal}
    {library && <CoachCycleLibraryDrawer api={draftApi} erasedApi={erasedApi} gym={gym} clients={clients} libraryTemplateApi={api}
      onEditTemplate={record => {
        if (record.template_id === template.id && !failure) setLibrary(false)
        else onEdit(record)
      }} onTemplateDeleted={id => { if (id === template.id) onDeleted() }} onClose={() => setLibrary(false)} />}
  </section>
}

/** A scope change destroys all mounted editor state, including unresolved requests. */
export default function CoachCycleDraftWorkspace(props: CoachCycleDraftWorkspaceProps) {
  return <DraftWorkspace key={`${props.ownerSubject}:${props.gym}:${props.athlete}`} {...props} />
}
function DraftWorkspace({ excelBetaReview, workoutResetApi, api, excelPublishApi, excelPreviewApi, templateApi, publishPreviewApi, commitV2Api, openPending, previewV2Api, previewV2AdmissionVersion, ownerSubject, gym, athlete, athleteName, onConnectApp, currentProgram, athleteHistory, getProgrammingMaxesV1, saveProgrammingMaxV1, getAthleteTrackingV1, draftNames = false, autoOpen = false, openProgram = null, libraryClients, erasedAthleteDraftApi, layout, today, initialDraftId, navigationRef, onBack, libraryTemplateApi, onEditLibraryTemplate }: CoachCycleDraftWorkspaceProps) {
  const twoScreen = layout === 'two-screen'
  const sheet = useRef<CoachSheetActions>(null)
  const [toolbarState, setToolbarState] = useState<CoachSheetToolbarState | null>(null)
  const [stripRunning, setStripRunning] = useState<Running | null>(null)
  const [priorRunningDraft, setPriorRunningDraft] = useState<CycleDraft>()
  const [queued, setQueuedState] = useState<Queued | null>(null)
  const queueRef = useRef<Queued | null>(null)
  const queuedRead = useRef<Promise<void> | null>(null)
  function setQueued(value: Queued | null) {
    queueRef.current = value
    setQueuedState(value)
  }
  const nextCycleActions = useRef<NextCycleActions>(null)
  const { confirm, confirmDialog } = useConfirm()
  const { ask, modal } = useBuilderDialog()
  const [attemptedCycle, setAttemptedCycle] = useState<CycleSelection>()
  const [intakeReadFailed, setIntakeReadFailed] = useState(false)
  const [historyState, setHistoryState] = useState<AthleteHistoryState>({ status: 'loading' })
  const [historyEpoch, setHistoryEpoch] = useState(0)
  useEffect(() => {
    if (!athleteHistory) return
    let active = true
    athleteHistory({ target_gym: gym, target_athlete: athlete })
      .then(history => { if (active) setHistoryState({ status: 'ready', history }) })
      .catch(() => { if (active) setHistoryState({ status: 'error' }) })
    return () => { active = false }
  }, [athleteHistory, gym, athlete, historyEpoch])
  const [percentMaxes, setPercentMaxes] = useState<PercentMaxResolver>()
  const [conversion, setConversion] = useState<PercentConversionRequest | null>(null)
  const trackingCache = useRef<AthleteTrackingV1 | undefined>(undefined)
  const maxesEpoch = useRef(0)
  const readPercentMaxes = useCallback(async (tracking?: AthleteTrackingV1) => {
    if (!getProgrammingMaxesV1 || !getAthleteTrackingV1) return undefined
    const target = { target_gym: gym, target_athlete: athlete }
    const [maxes, athleteTracking] = await Promise.all([getProgrammingMaxesV1(target), tracking ?? getAthleteTrackingV1(target)])
    return { maxes, tracking: athleteTracking }
  }, [getProgrammingMaxesV1, getAthleteTrackingV1, gym, athlete])
  useLayoutEffect(() => () => {
    maxesEpoch.current++
    trackingCache.current = undefined
  }, [readPercentMaxes, twoScreen])
  useEffect(() => {
    setPercentMaxes(undefined)
    const epoch = maxesEpoch.current
    readPercentMaxes().then(result => {
      if (epoch !== maxesEpoch.current || !result) return
      trackingCache.current = result.tracking
      setPercentMaxes(createPercentMaxResolver(result.maxes, result.tracking, twoScreen))
    })
      .catch(() => { /* Fall back to the existing sheet checks if either read is unavailable. */ })
  }, [readPercentMaxes, twoScreen])
  const savingMax = useRef(false)
  const pendingMax = useRef<{ input: SaveProgrammingMaxV1Input; saved: boolean } | null>(null)
  async function saveTrainingMax(exerciseId: string, value: number, unit: 'lb' | 'kg') {
    if (savingMax.current) throw new Error('A max is already saving. Try again in a moment.')
    if (!saveProgrammingMaxV1) throw new Error('Add the max in Profile → Maxes.')
    const epoch = maxesEpoch.current
    let request = pendingMax.current
    if (!request || request.input.exercise_id !== exerciseId || request.input.value !== value || request.input.unit !== unit) {
      request = { saved: false, input: {
        target_gym: gym, target_athlete: athlete, request_id: crypto.randomUUID(), exercise_id: exerciseId,
        value, unit, max_type: 'training_max', effective_from: localToday(), source: 'coach_entry',
        expected_profile_version: null, candidate_id: null,
      } }
      pendingMax.current = request
    }
    savingMax.current = true
    try {
      if (!request.saved) {
        try {
          await saveProgrammingMaxV1(request.input)
          request.saved = true
        } catch { throw new Error('Couldn’t save the max. Try again.') }
      }
      if (epoch !== maxesEpoch.current) return
      try {
        const result = await readPercentMaxes(trackingCache.current)
        if (epoch !== maxesEpoch.current) return
        if (result) trackingCache.current = result.tracking
        setPercentMaxes(result && createPercentMaxResolver(result.maxes, result.tracking, twoScreen))
      }
      catch { throw new Error('Max saved. Try again to refresh the sheet.') }
      pendingMax.current = null
    } finally { savingMax.current = false }
  }
  const [drafts, setDrafts] = useState<CoachCycleDraftSummary[]>([])
  // Cycle names for the picker, read once per draft revision (read-only; a failed read keeps the dated label).
  const [names, setNames] = useState<Record<string, DraftLabel>>({})
  const [drawer, setDrawer] = useState(false)
  const [published, setPublished] = useState('')
  const [publishedRecovery, setPublishedRecovery] = useState('')
  const [publishedVersions, setPublishedVersions] = useState<Record<string, number>>({})
  const [runningUnconfirmed, setRunningUnconfirmed] = useState(false)
  const [opened, setOpened] = useState<OpenDraft | null>(null)
  const openRef = useRef<OpenDraft | null>(null)
  const edits = useRef<CoachSheetDraft | null>(null)
  const pending = useRef<CoachCycleDraftSaveInput | null>(null)
  const busyRef = useRef(false)
  const alive = useRef(true)
  const autoOpened = useRef(false)
  const listVersion = useRef(0)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [listFailed, setListFailed] = useState(false)
  const [message, setMessage] = useState('')
  const note = (text: string) => setMessage(twoScreen ? '' : text)
  const [blocked, setBlocked] = useState(false)
  const [fatal, setFatal] = useState(false)
  const [betaRecoveryOnly, setBetaRecoveryOnly] = useState(false)
  const [hasPending, setHasPending] = useState(false)
  const [editVersion, setEditVersion] = useState(0)
  const [autosaving, setAutosaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const savingDraft = useRef<Promise<boolean> | null>(null)
  const leaving = useRef(false)
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [running, setRunning] = useState<Running | null>(null)
  const runningRequest = useRef<CoachCycleRunningUpdateInput | null>(null)
  const runningPublish = useRef<Promise<void> | null>(null)
  const runningRefreshes = useRef(new Set<Promise<boolean>>())
  const [runningWork, setRunningWork] = useState<NextCycleWork>(null)
  const [refreshingRunning, setRefreshingRunning] = useState(false)
  const runningBusy = runningWork !== null || refreshingRunning
  const [resetRefreshFailed, setResetRefreshFailed] = useState(false)
  const runningApi = excelBetaReview?.nextCycleApi?.runningState && excelBetaReview.nextCycleApi.runningUpdate ? excelBetaReview.nextCycleApi : null
  /** Read the exact draft link, with null reserved for an unavailable check. */
  async function readRunningState(draft: string | null): Promise<CoachCycleRunningState | null> {
    const api = twoScreen ? excelBetaReview?.nextCycleApi : runningApi
    if (!api?.runningState || !excelBetaReview) return null
    try {
      return await api.runningState({ gym, athlete, draft, expected_gate_epoch: excelBetaReview.gateEpoch })
    } catch { return null }
  }
  function refreshQueued() {
    if (queuedRead.current) return queuedRead.current
    const read = excelBetaReview?.nextCycleApi?.queuedState
    if (!twoScreen || !excelBetaReview || !read) return
    const input = { gym, athlete, expected_gate_epoch: excelBetaReview.gateEpoch }
    queuedRead.current = Promise.resolve().then(async () => {
      try {
        const state = await read(input)
        if (alive.current) setQueued(state.queued ? state : null)
      } catch {
        // The sheet and running state remain usable when the queue cannot be read.
        if (alive.current) setQueued(null)
      }
    }).finally(() => { queuedRead.current = null })
    return queuedRead.current
  }
  async function refreshQueuedAfterMutation() {
    // A read started before the mutation may still describe the old queue.
    if (queuedRead.current) await queuedRead.current
    if (alive.current) await refreshQueued()
  }

  async function readRunning(draft: string | null): Promise<Running | null> {
    const state = await readRunningState(draft)
    return state?.linked ? state : null
  }
  const [templates, setTemplates] = useState<CoachCycleTemplateSummary[]>([])
  const [templateLoading, setTemplateLoading] = useState(false)
  const [templateFailed, setTemplateFailed] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [targetUnit, setTargetUnit] = useState<'' | 'lb' | 'kg'>('')
  const [targetName, setTargetName] = useState('')
  type TemplateMutation = { operation: 'create'; input: CoachCycleTemplateCreateInput } | { operation: 'delete'; input: CoachCycleTemplateDeleteInput }
  const templatePending = useRef<TemplateMutation | null>(null)
  const [hasTemplatePending, setHasTemplatePending] = useState(false)
  const [sourceClean, setSourceClean] = useState(false)
  const [publishPreview, setPublishPreview] = useState<CoachCyclePublishPreview | null>(null)
  const [previewError, setPreviewError] = useState<{ message: string; source?: CoachCyclePublishSource; location?: string } | null>(null)
  const [previewNotice, setPreviewNotice] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const previewGeneration = useRef(0)
  const [reviewEpoch, setReviewEpoch] = useState(0)
  const [, setPublicationTick] = useState(0)
  let publicationRecovery: ReturnType<typeof readBrowserCoachCyclePendingV2Scope> = null
  let publicationRecoveryError = ''
  if (commitV2Api && ownerSubject) {
    try { publicationRecovery = readBrowserCoachCyclePendingV2Scope(ownerSubject) }
    catch (error) { publicationRecoveryError = error instanceof Error ? error.message : 'Publication recovery is unavailable.' }
  }
  let betaPublicationPending = false, betaRecoveryError = ''
  if (excelBetaReview) {
    try { betaPublicationPending = Boolean(readCoachExcelBetaPublicationRecovery(ownerSubject, { gym, athlete })) || Boolean(excelBetaReview.nextCycleApi && (() => { const saved = readNextCycleRecovery(ownerSubject, { gym, athlete }); return saved && !saved.resolved })()) }
    catch (error) { betaRecoveryError = error instanceof Error ? error.message : 'Publication recovery is unavailable.' }
  }
  useEffect(() => {
    if (!excelBetaReview) return
    const update = (event: Event) => {
      try {
        const key = coachExcelBetaPublicationRecoveryKey(ownerSubject, { gym, athlete })
        if (event instanceof StorageEvent ? event.key === key || event.key === null || Boolean(excelBetaReview.nextCycleApi && event.key === nextCycleRecoveryKey(ownerSubject, { gym, athlete })) : (event as CustomEvent<string>).detail === key) setPublicationTick(value => value + 1)
      } catch { setPublicationTick(value => value + 1) }
    }
    window.addEventListener('storage', update)
    window.addEventListener(COACH_EXCEL_BETA_RECOVERY_CHANGED, update)
    return () => { window.removeEventListener('storage', update); window.removeEventListener(COACH_EXCEL_BETA_RECOVERY_CHANGED, update) }
  }, [excelBetaReview, ownerSubject, gym, athlete])
  const scope = { gym, athlete }
  function clearPublishPreview() { setReviewEpoch(value => value + 1); previewGeneration.current++; setPublishPreview(null); setPreviewError(null); setPreviewNotice('') }
  function open(value: OpenDraft | null) {
    clearPublishPreview()
    setConversion(null)
    if (twoScreen) {
      setAttemptedCycle(undefined)
      setToolbarState(null)
      if (openRef.current?.id !== value?.id) {
        setPublished(''); setRunningUnconfirmed(false)
      }
      setSaveFailed(false)
    }
    openRef.current = value; setOpened(value); edits.current = value?.initial ?? null
    setSourceClean(Boolean(value?.saved && edits.current && snapshot(edits.current) === value.saved))
  }
  function errorMessage(error: unknown) {
    if (error instanceof CoachCycleDraftError || error instanceof CoachCycleTemplateError || error instanceof CoachCyclePublishError) {
      if (error.code === 'session_expired' || error.code === 'access_denied') {
        open(null); edits.current = null; pending.current = null; setDrafts([]); setTemplates([]); templatePending.current = null; setHasTemplatePending(false); setFatal(true)
        // Draft gate denial does not establish loss of managed historical custody.
        // The epoch-free status endpoint independently checks that custody.
        setBetaRecoveryOnly(Boolean(excelBetaReview && error instanceof CoachCycleDraftError && error.code === 'access_denied'))
      }
      if (error instanceof CoachCycleDraftError && ['revision_conflict', 'deleted', 'not_found', 'request_reused'].includes(error.code)) {
        setBlocked(true)
        return `${error.message} Your edits remain in this editor. Reload the saved version only when you are ready to discard them.`
      }
      return error.message
    }
    return 'The request could not be confirmed.'
  }
  async function refresh() {
    setLoading(true); setListFailed(false); if (twoScreen) setIntakeReadFailed(false)
    const version = ++listVersion.current
    const currentRead = () => alive.current && (!twoScreen || version === listVersion.current)
    const openedBeforeRead = openRef.current
    try {
      const list = await api.list({ ...scope, page_limit: 100 })
      if (!currentRead()) return
      setDrafts(list)
      if (twoScreen) await refreshCycleStrip(list, currentRead)
      if (currentRead()) {
        const current = openRef.current
        // Quick start: the first time the builder opens, go straight to the newest saved cycle,
        // or to new-cycle settings when this client has none.
        if (!twoScreen && openProgram && !autoOpened.current && !current) {
          autoOpened.current = true
          void openActiveSheet(list, openProgram)
        } else if (!twoScreen && autoOpen && !autoOpened.current && !current) {
          autoOpened.current = true
          const newest = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
          queueMicrotask(() => { if (!alive.current || openRef.current) return; if (newest) void load(newest.draft_id); else create() })
        }
        const latest = list.find(item => item.draft_id === current?.id)
        if (current?.revision && current.id === openedBeforeRead?.id && current.revision === openedBeforeRead.revision
          && current.sourceHash === openedBeforeRead.sourceHash
          && (latest ? latest.revision !== current.revision || latest.source_hash !== current.sourceHash : list.length < 100)) {
          clearPublishPreview(); setBlocked(true)
          setPreviewNotice('The saved draft changed or was deleted. Your edits remain here. Reload the saved draft before requesting another preview.')
        }
      }
    }
    catch (error) {
      if (!currentRead()) return
      setListFailed(true); setMessage(errorMessage(error))
      if (twoScreen && initialDraftId && !autoOpened.current && !openRef.current && !blockedError(error)) {
        autoOpened.current = true
        await load(initialDraftId, undefined, true)
      }
    }
    finally { if (currentRead()) setLoading(false) }
  }
  useEffect(() => { alive.current = true; void refresh(); return () => { alive.current = false } }, [api, gym, athlete]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (twoScreen || !draftNames) return
    const missing = drafts.filter(draft => names[draft.draft_id]?.revision !== draft.revision).slice(0, 30)
    if (!missing.length) return
    let active = true
    void Promise.all(missing.map(draft => api.read({ gym, athlete, draft: draft.draft_id })
      .then(record => [draft.draft_id, labelFor(record.source.intake, record.revision)] as const).catch(() => null)))
      .then(rows => { if (active) setNames(value => ({ ...value, ...Object.fromEntries(rows.filter(row => row !== null)) })) })
    return () => { active = false }
  }, [draftNames, drafts, api, gym, athlete]) // eslint-disable-line react-hooks/exhaustive-deps
  const hasEdits = () => Boolean(openRef.current && edits.current && snapshot(edits.current) !== openRef.current.saved)
  const needsLeaveDecision = () => Boolean(templatePending.current || pending.current || hasEdits())
  useBuilderBeforeUnload(() => twoScreen && needsLeaveDecision())

  function leaveEdits(skipAutosave = saveFailed, deadline?: number): true | Promise<boolean> {
    if (!needsLeaveDecision()) return true
    if (twoScreen) return flushBeforeLeaving(skipAutosave, deadline)
    return confirmLeaveEdits()
  }
  async function flushBeforeLeaving(skipAutosave: boolean, deadline?: number) {
    if (leaving.current) return false
    leaving.current = true
    try {
      if (!skipAutosave && (hasEdits() || pending.current)) {
        const save = flushAutosave()
        if (deadline === undefined) await save
        else if (!await waitForLeaveWork([save], deadline)) return false
      }
      return alive.current && (!needsLeaveDecision() || await confirmLeaveEdits())
    } finally { leaving.current = false }
  }
  async function confirmLeaveEdits() {
    if (templatePending.current && await ask({
      title: 'Leave with an unconfirmed template change?',
      body: 'The template change may already be stored. You can stay and retry the same request.',
      proceed: 'Leave draft',
    }) !== 'continue') return false

    const current = openRef.current
    const name = edits.current?.intake.name || current?.initial?.intake.name || 'this cycle'
    if (pending.current) return await ask({
      title: `Leave ${name} with an unconfirmed save?`,
      body: 'The last save may already be stored. Leaving discards the edits in this editor. Stay to retry the same save.',
      proceed: 'Leave draft',
    }) === 'continue'
    if (!hasEdits()) return true

    const choice = await ask({
      title: `Leave ${name}?`, body: 'You changed this cycle since you last saved.',
      proceed: 'Leave without saving', save: !blocked && !current?.previous,
    })
    if (choice === 'stay' || !alive.current || current !== openRef.current) return false
    if (choice === 'continue') return true
    if (twoScreen) return flushAutosave()
    const draft = edits.current
    if (!draft) return false
    try { await save(draft); return true }
    catch { return false }
  }
  async function refreshCycleStrip(list: CoachCycleDraftSummary[], currentRead: () => boolean) {
    const runningRead = readRunningState(null)
    void refreshQueued()
    const labels: Record<string, DraftLabel> = {}
    let failed = false
    // Listing returns metadata only. Limit concurrent full-sheet reads and reuse unchanged labels.
    for (let index = 0; index < list.length && currentRead(); index += 8) {
      await Promise.all(list.slice(index, index + 8).map(async draft => {
        const cached = names[draft.draft_id]
        if (cached?.revision === draft.revision) { labels[draft.draft_id] = cached; return }
        try {
          const record = await api.read({ ...scope, draft: draft.draft_id })
          if (record.revision === draft.revision && record.source_hash === draft.source_hash && record.source.intake.client === athlete) {
            labels[draft.draft_id] = labelFor(record.source.intake, record.revision)
          } else failed = true
        } catch { failed = true }
      }))
    }
    const state = await runningRead
    if (!currentRead()) return
    const linked = state ? state.linked ? state : null : stripRunning
    setStripRunning(linked)
    setNames(labels)
    setIntakeReadFailed(failed || Boolean(excelBetaReview?.nextCycleApi?.runningState && !state))
    if (autoOpened.current || openRef.current) return
    autoOpened.current = true
    const saved = list.map(draft => ({ ...draft, intake: labels[draft.draft_id] }))
    const cycles = classifyCycles(saved, linked, today, undefined, queuedDraftId(queueRef.current))
    const next = cycles.next[0]
    if (initialDraftId) await load(initialDraftId, state, true)
    else if (cycles.current) await load({ kind: 'current', draftId: cycles.current.draft_id }, state ?? linked)
    else if (next) await load({ kind: 'next', draftId: next.draft_id }, state)
    else create()
  }

  async function openActiveSheet(list: CoachCycleDraftSummary[], program: { name: string; startOn?: string | null }) {
    const linked = await readRunning(null)
    if (!alive.current || openRef.current) return
    if (linked) { await load(linked.draft_id, linked); return }
    const newest = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, ACTIVE_SHEET_SEARCH_LIMIT)
    const found: { id: string; intake: { name: string; start: string } }[] = []
    for (const draft of newest) {
      try {
        const record = await api.read({ ...scope, draft: draft.draft_id })
        found.push({ id: draft.draft_id, intake: record.source.intake })
        if (matchActiveSheet(found, program)?.exact) break
      } catch { /* an unreadable draft is skipped */ }
      if (!alive.current || openRef.current) return
    }
    const match = matchActiveSheet(found, program)
    if (match) { await load(match.id); return }
    setMessage(`No saved sheet matches the active program “${program.name}”. It may have been built outside the sheet builder. Use View programs on the client page to see it.`)
  }
  async function load(draft: string | Exclude<CycleSelection, { kind: 'new' }>, known?: CoachCycleRunningState | null, justCreated = false) {
    if (!navigationAvailable()) return
    const permission = leaveEdits()
    if ((permission !== true && !await permission) || !alive.current || !navigationAvailable()) return
    const id = typeof draft === 'string' ? draft : draft.draftId
    if (typeof draft !== 'string') setAttemptedCycle(draft)
    busyRef.current = true; setBusy(true); setMessage('')
    try {
      const [record, live] = await Promise.all([
        api.read({ ...scope, draft: id }),
        known !== undefined ? Promise.resolve(known) : readRunningState(twoScreen ? null : id),
      ])
      if (!alive.current) return
      if (record.source.intake.client !== athlete) throw new CoachCycleDraftError('invalid')
      const initial = editorSource(record)
      if (!validStructure(initial.intake, initial.counts, initial.sheets, initial.blockIds ? nameStarts(initial.intake, initial.blockIds, initial.switches) : undefined)) {
        setMessage('This saved draft needs repair: its worksheet structure is invalid. It was not opened; any current edits remain here.')
        return
      }
      pending.current = null; setHasPending(false); setBlocked(false)
      const linked = live ? live.linked ? live : null : twoScreen ? stripRunning : null
      const runningNow = linked?.draft_id === id ? linked : null
      const previous = twoScreen && !justCreated && classifyCycles([{ ...record, intake: initial.intake }], linked, today, undefined, queuedDraftId(queueRef.current)).previous.length > 0
      setRunning(runningNow); runningRequest.current = null
      if (twoScreen) {
        setStripRunning(linked)
        setNames(labels => ({ ...labels, [id]: labelFor(initial.intake, record.revision) }))
        setDrafts(list => list.map(item => item.draft_id === id ? record : item))
      }
      const completed = runningNow ? runningCompleted(runningNow) : record.completed_workouts
      open({ id, revision: record.revision, initial, saved: snapshot(initial), sourceHash: record.source_hash, savedAt: record.updated_at, mount: (openRef.current?.mount ?? 0) + 1, ...(completed?.length ? { completed } : {}), ...(previous ? { previous: record } : {}) })
      note(runningNow || previous ? '' : `Opened private draft revision ${record.revision}.`)
    } catch (error) {
      if (alive.current) {
        const detail = errorMessage(error)
        setMessage(typeof draft === 'string' ? detail : `Could not open this cycle. ${detail}${openRef.current ? ' The open worksheet is still shown.' : ''}`)
      }
    }
    finally { busyRef.current = false; if (alive.current) setBusy(false) }
  }
  async function create() {
    if (!navigationAvailable()) return
    const permission = leaveEdits()
    if ((permission !== true && !await permission) || !alive.current || !navigationAvailable()) return
    pending.current = null; setHasPending(false); setBlocked(false); setRunning(null); runningRequest.current = null; note('New private draft. Create the worksheet, then save it to Coach storage.')
    open({ id: crypto.randomUUID(), revision: 0, mount: (openRef.current?.mount ?? 0) + 1 })
  }
  async function save(draft: CoachSheetDraft) {
    if (busyRef.current || blocked || openRef.current?.previous) throw new Error('Resolve the current request before saving.')
    const current = openRef.current
    // FortuneSheet may attach undefined optional fields. Normalize to the exact
    // JSON source sent over the wire before validating its JSON-only contract.
    const source: unknown = JSON.parse(snapshot(draft))
    if (!current || !isCoachCycleDraftSource(source) || source.intake.client !== athlete) {
      setMessage('This draft must contain the selected client and a valid generated worksheet before saving.')
      throw new Error('Invalid draft source')
    }
    if (pending.current && snapshot(pending.current.source) !== snapshot(source)) {
      setMessage('The previous save is unconfirmed. Retry that exact save first; your newer edits remain here.')
      throw new Error('Unconfirmed previous save')
    }
    const request = pending.current ?? { ...scope, draft: current.id, expected_revision: current.revision, request_id: crypto.randomUUID(), source }
    clearPublishPreview()
    pending.current = request; setHasPending(true)
    busyRef.current = true; setBusy(true); note('Saving private draft…')
    try {
      const record = await saveVerifiedDraft(api, request)
      if (!alive.current) throw new Error('Workspace closed')
      pending.current = null; setHasPending(false)
      const saved = snapshot(request.source)
      const next = { ...current, revision: record.revision, saved, sourceHash: record.source_hash, savedAt: record.updated_at }
      openRef.current = next; setOpened(next)
      setSourceClean(Boolean(edits.current && snapshot(edits.current) === saved))
      const matchingDraft = cycles.current
      if (matchingDraft?.draft_id === current.id && matchingDraft.revision === stripRunning?.published_draft_revision) {
        setPriorRunningDraft(matchingDraft)
      }
      setDrafts(list => [record, ...list.filter(item => item.draft_id !== record.draft_id)])
      if (twoScreen) setNames(labels => ({ ...labels, [record.draft_id]: labelFor(record.source.intake, record.revision) }))
      if (!twoScreen && edits.current && snapshot(edits.current) !== saved) {
        setMessage(`Revision ${record.revision} is stored. Newer edits remain unsaved; save them next.`)
        throw new Error('Newer edits remain unsaved')
      }
      note(`Private draft saved and verified at revision ${record.revision}. Nothing was published.`)
    } catch (error) {
      if (alive.current && pending.current) {
        const detail = errorMessage(error)
        setMessage(twoScreen && !blockedError(error) ? '' : `${detail}${blockedError(error) ? '' : ' Save is unconfirmed; retry the same save before submitting a new source. Your edits remain here.'}`)
      }
      throw error
    } finally { busyRef.current = false; if (alive.current) setBusy(false) }
  }
  function flushAutosave(drain = true): Promise<boolean> {
    clearTimeout(autosaveTimer.current)
    if (savingDraft.current) {
      return drain ? savingDraft.current.then(ok => ok && flushAutosave()) : savingDraft.current
    }
    if (!hasEdits() && !pending.current) return Promise.resolve(true)
    if (busyRef.current || blocked || fatal || openRef.current?.previous) return Promise.resolve(false)
    const id = openRef.current?.id
    const task = async () => {
      setAutosaving(true)
      try {
        // Resolve the original receipt before attempting any edits made during that save.
        do {
          const draft = pending.current?.source ?? edits.current
          if (!draft || !alive.current || openRef.current?.id !== id) return false
          await save({ ...draft, sheets: draft.sheets as Sheet[] })
        } while (drain && hasEdits() && alive.current && openRef.current?.id === id)
        setSaveFailed(false)
        return alive.current && openRef.current?.id === id
      } catch {
        if (alive.current) setSaveFailed(true)
        return false
      } finally {
        if (alive.current) setAutosaving(false)
      }
    }
    savingDraft.current = task().finally(() => { savingDraft.current = null })
    return savingDraft.current
  }
  async function retryPending() {
    const request = pending.current
    if (!request) return
    try { await save({ ...request.source, sheets: request.source.sheets as Sheet[] }) } catch { /* Recovery is explained above; keep editor mounted. */ }
  }
  async function remove() {
    const current = openRef.current
    if (!current || current.revision < 1 || busyRef.current || pending.current || blocked) return
    if (excelBetaReview) {
      try {
        const key = coachExcelBetaPublicationRecoveryKey(ownerSubject, scope)
        if (typeof navigator.locks?.request !== 'function') throw new Error('This browser cannot safely coordinate publication recovery across tabs.')
        await navigator.locks.request(key, { mode: 'exclusive', ifAvailable: true }, async lock => {
          if (!lock) throw new Error('Another tab is checking or publishing this client cycle. Wait for it to finish before deleting a draft.')
          if (!alive.current || busyRef.current) return
          if (readCoachExcelBetaPublicationRecovery(ownerSubject, scope) || excelBetaReview.nextCycleApi && (() => { const saved = readNextCycleRecovery(ownerSubject, scope); return saved && !saved.resolved })()) {
            setMessage('Resolve the retained publication request before deleting a private draft. The original request may already have published.'); return
          }
          if (excelBetaReview.nextCycleApi) {
            const saved = readNextCycleRecovery(ownerSubject, scope)
            if (saved?.resolved && saved.input.draft === current.id) {
              const state = await excelBetaReview.nextCycleApi.status({ ...scope, request_id: saved.input.request_id })
              if (state.status === 'pending') { setMessage('Cancel the queued program first before deleting its source draft.'); return }
            }
          }
          await deleteUnpublishedDraft(current)
        })
      } catch (error) { if (alive.current) setMessage(error instanceof Error ? error.message : 'Publication recovery cannot be checked. Draft deletion is unavailable.') }
      return
    }
    await deleteUnpublishedDraft(current)
  }
  async function deleteUnpublishedDraft(current: OpenDraft) {
    if (commitV2Api && ownerSubject) {
      try {
        if (readBrowserCoachCyclePendingV2Scope(ownerSubject)) {
          setMessage('Resolve the retained publication request before deleting a private draft. The original request may already have published.'); return
        }
      } catch { setMessage('Publication recovery cannot be checked in this browser. Draft deletion is unavailable until recovery is restored.'); return }
    }
    if (await ask({
      title: 'Delete this draft?',
      body: excelBetaReview?.nextCycleApi
        ? 'This deletes the saved draft and discards your edits. Deleting the draft cancels any queued program built from it. The athlete stays on their current program.'
        : 'This deletes the saved draft and discards your edits. The athlete keeps their existing programs.',
      proceed: 'Delete this draft',
    }) !== 'continue' || !alive.current || openRef.current !== current || busyRef.current) return
    busyRef.current = true; setBusy(true)
    try {
      await api.delete({ ...scope, draft: current.id, expected_revision: current.revision, request_id: crypto.randomUUID() })
      if (!alive.current) return
      open(null); setDrafts(list => list.filter(item => item.draft_id !== current.id)); setMessage('Private draft deleted. Nothing was published.')
      void refreshQueuedAfterMutation()
    } catch (error) {
      if (alive.current) { setBlocked(true); setMessage(`${errorMessage(error)} Delete was not confirmed. Reload the draft list and saved version before trying another delete.`) }
    } finally { busyRef.current = false; if (alive.current) setBusy(false); if (excelBetaReview?.nextCycleApi) setTimeout(() => window.dispatchEvent(new CustomEvent(COACH_EXCEL_BETA_RECOVERY_CHANGED, { detail: coachExcelBetaPublicationRecoveryKey(ownerSubject, scope) })), 0) }
  }
  async function refreshTemplates() {
    if (!templateApi) return
    setTemplateLoading(true); setTemplateFailed(false)
    try { const list = await templateApi.list({ gym, page_limit: 100 }); if (alive.current) setTemplates(list) }
    catch (error) { if (alive.current) { setTemplateFailed(true); setMessage(errorMessage(error)) } }
    finally { if (alive.current) setTemplateLoading(false) }
  }
  useEffect(() => { if (templateApi) void refreshTemplates() }, [templateApi, gym]) // eslint-disable-line react-hooks/exhaustive-deps
  async function runTemplateMutation(mutation: TemplateMutation) {
    if (!templateApi || busyRef.current) return
    templatePending.current = mutation; setHasTemplatePending(true)
    busyRef.current = true; setBusy(true)
    try {
      if (mutation.operation === 'create') {
        const receipt = await templateApi.create(mutation.input)
        const record = await templateApi.read({ gym, template: mutation.input.template })
        if (!alive.current) return
        if (record.snapshot_hash !== receipt.snapshot_hash || record.revision !== receipt.revision) throw new CoachCycleTemplateError('source_conflict')
        setTemplates(list => [{ ...record, name: record.snapshot.name }, ...list.filter(item => item.template_id !== record.template_id)])
        setSelectedTemplate(record.template_id)
        setMessage('Reusable template saved and verified. It contains exercise names, raw prescriptions and instructions. Nothing was published.')
      } else {
        await templateApi.delete(mutation.input)
        if (!alive.current) return
        setTemplates(list => list.filter(item => item.template_id !== mutation.input.template))
        if (selectedTemplate === mutation.input.template) setSelectedTemplate('')
        setMessage('Reusable template deleted. Existing drafts and athlete programs are unchanged.')
      }
      templatePending.current = null; setHasTemplatePending(false)
    } catch (error) {
      if (!alive.current) return
      const terminal = error instanceof CoachCycleTemplateError && ['source_conflict', 'revision_conflict', 'request_reused', 'exists', 'not_found', 'invalid', 'access_denied', 'session_expired'].includes(error.code)
      if (terminal) { templatePending.current = null; setHasTemplatePending(false) }
      setMessage(`${errorMessage(error)}${terminal ? ' Current draft edits are preserved.' : ' Template change is unconfirmed. Retry the same template request before another template change.'}`)
    } finally { busyRef.current = false; if (alive.current) setBusy(false) }
  }
  async function saveTemplate() {
    const current = openRef.current
    if (!templateApi || busyRef.current || templatePending.current || pending.current || blocked || !current?.revision || !current.sourceHash) return
    if (!edits.current || snapshot(edits.current) !== current.saved) { setMessage('Save and verify the current draft edits before creating a reusable template.'); return }
    try { extractCoachCycleTemplate(JSON.parse(snapshot(edits.current))) }
    catch { setMessage('This draft cannot become a template yet. Use literal text cells and a valid generated worksheet; formulas or conflicting source representations need correction.'); return }
    if (await ask({
      title: 'Save as a reusable template?',
      body: 'The template keeps exercise names, weekly prescriptions and instructions. Check them for client-specific information first.',
      proceed: 'Save template',
    }) !== 'continue' || !alive.current || current !== openRef.current || hasEdits()) return
    void runTemplateMutation({ operation: 'create', input: { gym, athlete, draft: current.id, template: crypto.randomUUID(), request_id: crypto.randomUUID(), expected_revision: current.revision, expected_source_hash: current.sourceHash } })
  }
  async function applyTemplate() {
    if (!templateApi || busyRef.current || templatePending.current || pending.current || blocked || !selectedTemplate || !targetDate || !targetUnit) return
    const permission = leaveEdits()
    if ((permission !== true && !await permission) || !alive.current || busyRef.current) return
    const sourceBeforeRead = snapshot(edits.current)
    busyRef.current = true; setBusy(true)
    try {
      const record = await templateApi.read({ gym, template: selectedTemplate })
      if (!alive.current) return
      const copy = copyCoachCycleTemplate(record.snapshot, { athleteId: athlete, clientName: athleteName, start: targetDate, unit: targetUnit, ...(targetName.trim() ? { name: targetName.trim() } : {}) })
      if (sourceBeforeRead !== snapshot(edits.current) && await ask({
        title: 'Open the template copy?',
        body: 'You made more edits while the template loaded. Opening the copy discards those newer edits.',
        proceed: 'Discard edits and open copy',
      }) !== 'continue') return
      if (!alive.current) return
      const initial = { ...copy.source, sheets: copy.source.sheets as Sheet[] }
      open({ id: copy.draftId, revision: 0, initial, mount: (openRef.current?.mount ?? 0) + 1 })
      setBlocked(false)
      setMessage(`Template copied into a new unsaved draft for ${athleteName}. Review its dates, ${targetUnit} default unit and all prescriptions before saving or publication.${copy.unitChanged ? ' The default unit changed; unitless weights keep their written numbers and use the new unit.' : ''} Prior interpretation and percentage resolutions were cleared.`)
    } catch (error) { if (alive.current) setMessage(error instanceof CoachCycleTemplateError ? errorMessage(error) : 'The template could not be copied. Check its contents, start date and default unit. Current draft edits are preserved.') }
    finally { busyRef.current = false; if (alive.current) setBusy(false) }
  }
  async function deleteTemplate() {
    if (!selectedTemplate || busyRef.current || templatePending.current) return
    if (await ask({
      title: 'Delete this reusable template?', body: 'This removes the reusable template. Cycles made from it keep their own copies.',
      proceed: 'Delete template',
    }) !== 'continue' || !alive.current) return
    void runTemplateMutation({ operation: 'delete', input: { gym, template: selectedTemplate, request_id: crypto.randomUUID(), expected_revision: 1 } })
  }
  function draftChanged(draft: CoachSheetDraft) {
    const changed = snapshot(edits.current) !== snapshot(draft)
    edits.current = draft
    const clean = Boolean(openRef.current?.saved && snapshot(draft) === openRef.current.saved)
    setSourceClean(clean)
    if (changed) {
      if (twoScreen) {
        setEditVersion(version => version + 1)
        const id = openRef.current?.id
        if (id) clearPublished(id)
      }
      clearPublishPreview()
      setPreviewNotice(clean ? 'Request a fresh server preview for the saved revision.' : 'The worksheet changed. Save and verify these edits before requesting a fresh server preview.')
    }
  }
  async function previewSavedCycle() {
    const current = openRef.current
    if (!publishPreviewApi || busyRef.current || pending.current || templatePending.current || blocked || !current?.revision || !current.sourceHash) return
    if (!edits.current || snapshot(edits.current) !== current.saved) {
      clearPublishPreview(); setPreviewNotice('Save and verify the current worksheet edits before requesting a server preview.'); return
    }
    clearPublishPreview()
    const generation = previewGeneration.current
    busyRef.current = true; setBusy(true); setPreviewLoading(true)
    const request = { ...scope, draft: current.id, expected_revision: current.revision }
    const stillCurrent = () => alive.current && generation === previewGeneration.current && openRef.current?.id === current.id
      && openRef.current.revision === current.revision && openRef.current.sourceHash === current.sourceHash
      && openRef.current.saved === current.saved && snapshot(edits.current) === current.saved
    try {
      const result = await publishPreviewApi.preview(request)
      if (!stillCurrent()) return
      if (result.gym_id !== gym || result.athlete_id !== athlete || result.draft_id !== current.id || result.draft_revision !== current.revision
        || result.source_hash !== current.sourceHash || result.local_only !== true || result.publication_authorized !== false) throw new CoachCyclePublishError('conflict', 'cycle_publish_source_integrity')
      setPublishPreview(result)
      setPreviewNotice('The server checked this saved revision. This is a preview only; publishing remains unavailable.')
    } catch (error) {
      if (!stillCurrent()) return
      if (error instanceof CoachCyclePublishError && (error.code === 'session_expired' || error.code === 'access_denied')) {
        errorMessage(error); return
      }
      if (error instanceof CoachCyclePublishError && (error.code === 'conflict' || error.code === 'not_found')) {
        setBlocked(true)
        setPreviewError({ message: "The saved draft or the athlete’s current program changed. Your edits remain here. Reload the saved draft before requesting another server preview." })
      } else {
        const message = error instanceof CoachCyclePublishError
          ? error.reason === 'cycle_publish_capacity_exceeded' ? 'This cycle exceeds the supported preview capacity. Reduce the training days, exercise blocks, set groups or sets, then save and preview again.'
            : error.code === 'blocked' ? error.message
              : error.code === 'unavailable' ? 'Server cycle preview is unavailable. This capability remains closed.'
                : 'The server preview could not be completed. Try previewing the saved revision again.'
          : 'The server preview could not be completed. Try previewing the saved revision again.'
        setPreviewError({ message, ...(error instanceof CoachCyclePublishError && error.source ? { source: error.source } : {}),
          ...(error instanceof CoachCyclePublishError && error.reason === 'cycle_publish_schedule_invalid' ? { location: 'Cycle intake · Start date' } : {}) })
      }
    } finally { busyRef.current = false; if (alive.current) { setBusy(false); setPreviewLoading(false) } }
  }
  function publishRunning(retryOnly = false) {
    if (runningPublish.current || runningBusy) return
    runningPublish.current = runRunningPublish(retryOnly).finally(() => { runningPublish.current = null })
  }
  async function runRunningPublish(retryOnly: boolean) {
    const current = openRef.current, api2 = runningApi
    if (!current || !running || !api2?.runningUpdate || !excelBetaReview) return
    const retained = runningRequest.current
    const retry = retained?.draft === current.id && (retryOnly || retained.expected_revision === current.revision)
    if (retryOnly && !retry) return
    setRunningWork('checking'); setPublished(''); note('Checking what the athlete has done…')
    try {
      const checked = await readRunningState(current.id)
      if (!alive.current) return
      if (retryOnly && !checked) {
        setMessage('The running cycle could not be checked. Try checking the update again.')
        return
      }
      if (!retryOnly && !checked?.linked) {
        setRunning(null); setMessage(`This sheet is no longer ${athleteName}’s running program. Nothing was published.`); return
      }
      // A retry uses the original request even if the active assignment has since changed.
      // The server checks its receipt before it checks whether the assignment is still active.
      const fresh = checked?.linked ? checked : running
      const doneKey = (rows: { week: number; weekday: number }[]) => rows.map(row => `${row.week}:${row.weekday}`).sort().join(',')
      if (!retryOnly && doneKey(fresh.done) !== doneKey(running.done)) {
        setRunning(fresh); runningRequest.current = null; setRunningUnconfirmed(false)
        open({ ...current, mount: current.mount + 1, initial: edits.current ?? current.initial, completed: runningCompleted(fresh) })
        setMessage(RUNNING_MESSAGES.RUNNING_UPDATE_DONE_CHANGED)
        return
      }
      setRunning(fresh)
      if (twoScreen && !retry) {
        const left = runningCycleProgress(fresh, cycles.current, runningEnd, priorRunningDraft).workoutsLeft
        const workouts = left === null ? 'workouts' : `${left} workout${left === 1 ? '' : 's'}`
        if (!await confirm({
          title: `Update the ${workouts} ${athleteName} hasn't done yet?`,
          body: <>Done workouts don't change.{fresh.opened.length > 0 && <><br />{`${athleteName} may be working out right now.`}</>}</>,
          confirmLabel: 'Update workouts', cancelLabel: 'Keep editing',
        })) return
      }
      if (!twoScreen && fresh.opened.length && !runningRequest.current
        && await ask({
          title: 'Send changes while the athlete may be working out?',
          body: `${athleteName} opened ${fresh.opened.map(dayLabel).join(', ')} in the last 3 hours and may be working out now. A workout locks as soon as they log a set.`,
          proceed: 'Send changes',
        }) !== 'continue') {
        setMessage('Not published. Your saved edits remain here.'); return
      }
      if (!alive.current) return
      if (twoScreen && (current !== openRef.current || (!retry && hasEdits()))) {
        setMessage('The worksheet changed. Check it and publish again.'); return
      }
      const input: CoachCycleRunningUpdateInput = retry && retained
        ? retained
        : { request_id: crypto.randomUUID(), gym, athlete, draft: current.id, expected_revision: current.revision, expected_assignment: fresh.assignment_id,
            expected_done: fresh.done.map(row => [row.week, row.weekday] as [number, number]), expected_gate_epoch: excelBetaReview.gateEpoch }
      runningRequest.current = input
      note('Publishing the update…')
      setRunningWork('publishing')
      const result = await api2.runningUpdate(input)
      if (!alive.current) return
      setRunningWork('checking')
      runningRequest.current = null
      setRunningUnconfirmed(false)
      if (twoScreen) {
        await updateRunningAfterPublish()
        if (!alive.current) return
        markPublished(input.draft, input.expected_revision)
      }
      if (result.status === 'no_changes') {
        setMessage('Nothing to update: the workouts still to come already match this sheet.')
        return
      }
      const count = result.changed_days.length
      setMessage('')
      setPublished(`Updated ${count} ${count === 1 ? 'workout' : 'workouts'} in “${fresh.program_name}” for ${athleteName} (${result.changed_days.map(([week, weekday]) => dayLabel({ week, weekday })).join(', ')}). Done workouts did not change.`)
      if (!twoScreen) {
        const after = await readRunning(current.id)
        if (alive.current && after) setRunning(after)
      }
    } catch (error) {
      if (!alive.current) return
      setRunningWork('checking')
      setRunningUnconfirmed(false)
      if (error instanceof CoachExcelNextCycleError) {
        if (error.code === 'session_expired' || error.code === 'access_denied') { runningRequest.current = null; setFatal(true); return }
        if (error.code === 'ambiguous' || error.code === 'network' || error.code === 'retryable') {
          if (twoScreen) setRunningUnconfirmed(true)
          else setMessage('The update could not be confirmed. Publish again to retry the same update; it will not be applied twice.')
          return
        }
        runningRequest.current = null
        if (error.code === 'conflict' && error.reason && RUNNING_MESSAGES[error.reason]) {
          if (error.reason === 'RUNNING_UPDATE_DONE_CHANGED' || error.reason === 'RUNNING_UPDATE_WORKOUT_STARTED') {
            const fresh = await readRunning(current.id)
            if (alive.current && fresh) { setRunning(fresh); open({ ...current, mount: current.mount + 1, initial: edits.current ?? current.initial, completed: runningCompleted(fresh) }) }
          }
          setMessage(RUNNING_MESSAGES[error.reason]); return
        }
        if (error.code === 'blocked') { setMessage(error.message); return }
      }
      runningRequest.current = null
      setMessage('The update could not be published. Nothing changed. Try again.')
    } finally { if (alive.current) setRunningWork(null) }
  }
  const [publishRequest, setPublishRequest] = useState(0)
  const [publishWork, setPublishWork] = useState<NextCycleWork>(null)
  const publishBusy = publishWork !== null
  const nextCycleWork = useRef<{ done: Promise<void>; finish(): void } | null>(null)
  const publishBusyChanged = useCallback((work: NextCycleWork) => {
    setPublishWork(work)
    // The preview owns the publish request and reports when its work settles.
    if (work && !nextCycleWork.current) {
      let finish!: () => void
      const done = new Promise<void>(resolve => { finish = resolve })
      nextCycleWork.current = { done, finish }
    } else if (!work) {
      nextCycleWork.current?.finish()
      nextCycleWork.current = null
    }
  }, [])
  const [library, setLibrary] = useState(false)
  const nameCopy = useRef<string | null>(null)
  useLayoutEffect(() => {
    const draftId = nameCopy.current
    nameCopy.current = null
    if (draftId && draftId === opened?.id) sheet.current?.openSettings({ focusName: true })
  }, [opened?.id])
  useEffect(() => {
    if (!twoScreen || busy || runningBusy || publishBusy || blocked || fatal || saveFailed || sourceClean || !hasEdits()) return
    autosaveTimer.current = setTimeout(() => { void flushAutosave(false) }, BUILDER_AUTOSAVE_DELAY)
    return () => clearTimeout(autosaveTimer.current)
  }, [twoScreen, busy, runningBusy, publishBusy, blocked, fatal, saveFailed, sourceClean, editVersion, opened?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const navigationAvailable = () => (!busyRef.current || Boolean(twoScreen && savingDraft.current))
    && !(twoScreen && (runningPublish.current || runningRefreshes.current.size || nextCycleWork.current))
  async function waitForLeaveWork(work: Promise<unknown>[], deadline: number) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const settled = await Promise.race([
        Promise.allSettled(work).then(() => true),
        new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), Math.max(0, deadline - Date.now())) }),
      ])
      if (!settled && alive.current) setMessage('The builder is still working. Wait a moment and try leaving again.')
      return settled
    } finally { clearTimeout(timer) }
  }
  async function requestLeave() {
    const deadline = Date.now() + 10_000
    let skipAutosave = saveFailed
    while (alive.current) {
      const saving = savingDraft.current
      const work = [runningPublish.current, nextCycleWork.current?.done ?? null, saving, ...runningRefreshes.current]
        .filter(task => task !== null)
      if (!work.length) return navigationAvailable() && await leaveEdits(skipAutosave, deadline)
      if (!await waitForLeaveWork(work, deadline)) return false
      if (saving) skipAutosave = !await saving
    }
    return false
  }
  useImperativeHandle(twoScreen ? navigationRef : undefined, () => ({
    canLeave: () => navigationAvailable() && !savingDraft.current && !needsLeaveDecision(),
    requestLeave,
  }))
  const readOnly = Boolean(opened?.previous)
  const selectedCycle: CycleSelection | undefined = !opened ? undefined : readOnly
    ? { kind: 'previous', draftId: opened.id } : opened.id === stripRunning?.draft_id
      ? { kind: 'current', draftId: opened.id } : edits.current ? { kind: 'next', draftId: opened.id } : { kind: 'new' }
  const openCycle = twoScreen && opened && selectedCycle?.kind === 'next' && edits.current
    ? { draft_id: opened.id, revision: opened.revision, updated_at: drafts.find(draft => draft.draft_id === opened.id)?.updated_at ?? '', intake: edits.current.intake } : undefined
  const cycleDrafts = twoScreen ? drafts.filter(draft => draft.draft_id !== openCycle?.draft_id)
    .map(draft => ({ ...draft, intake: names[draft.draft_id]?.revision === draft.revision ? names[draft.draft_id] : undefined })) : []
  const cycles = classifyCycles(cycleDrafts, stripRunning, today, openCycle, queuedDraftId(queued))
  const runningEnd = currentProgram?.id === stripRunning?.assignment_id ? currentProgram?.endOn : undefined
  const runningSelected = opened && stripRunning?.draft_id === opened.id ? stripRunning : null
  const progress = stripRunning && runningCycleProgress(stripRunning, cycles.current, runningEnd, priorRunningDraft)
  const alreadyPublished = Boolean(opened && sourceClean && publishedVersions[opened.id] === opened.revision)
  function clearPublished(id: string) {
    setPublishedVersions(versions => {
      if (versions[id] === undefined) return versions
      const remaining = { ...versions }
      delete remaining[id]
      return remaining
    })
  }
  function markPublished(id: string, revision: number) {
    if (openRef.current?.id === id && openRef.current.revision === revision && !hasEdits()) {
      setPublishedVersions(versions => ({ ...versions, [id]: revision }))
    }
  }
  function selectCycle(selection: CycleSelection) {
    if (attemptedCycle && ((selection.kind === 'new' && selectedCycle?.kind === 'new')
      || ('draftId' in selection && selection.draftId === opened?.id))) {
      setAttemptedCycle(undefined)
      setMessage('')
    } else if (selection.kind === 'new') create()
    else void load(selection)
  }
  async function updateRunningAfterPublish() {
    void refreshQueuedAfterMutation()
    await refreshRunning()
  }
  function refreshRunning() {
    setRefreshingRunning(true)
    const task = readAndApplyRunning().finally(() => {
      runningRefreshes.current.delete(task)
      if (alive.current && !runningRefreshes.current.size) setRefreshingRunning(false)
    })
    runningRefreshes.current.add(task)
    return task
  }
  async function readAndApplyRunning() {
    const currentId = openRef.current?.id
    const live = await readRunningState(null)
    if (!alive.current || openRef.current?.id !== currentId || !live) return false
    const linked = live.linked ? live : null
    setStripRunning(linked)
    if (!linked) { setRunning(null); return true }
    const current = openRef.current
    if (current?.id === linked.draft_id) {
      setRunning(linked)
      const completed = runningCompleted(linked)
      if (snapshot(completed) !== snapshot(current.completed ?? [])) {
        open({ ...current, initial: edits.current ?? current.initial, completed, mount: current.mount + 1 })
      }
    } else setRunning(null)
    return true
  }

  async function workoutCleared(label: string) {
    if (!alive.current) return
    setHistoryState({ status: 'loading' })
    setHistoryEpoch(epoch => epoch + 1)
    const refreshed = await refreshRunning()
    if (!alive.current) return
    setResetRefreshFailed(!refreshed)
    setMessage(`${label} cleared.`)
  }
  async function retryResetRefresh() {
    const refreshed = await refreshRunning()
    if (!alive.current) return
    setResetRefreshFailed(!refreshed)
  }

  async function copyFromLibrary(record: Pick<CoachCycleDraftRecord, 'source'>, clientName: string, fromLibrary = false, templateName?: string) {
    if (busyRef.current || pending.current || blocked) return
    const permission = leaveEdits()
    if ((permission !== true && !await permission) || !alive.current || busyRef.current) return
    try {
      const start = nextMondayIso()
      const original = extractCoachCycleTemplate(record.source)
      const copy = copyCoachCycleTemplate(original, { athleteId: athlete, clientName: athleteName, start, unit: original.unit, name: templateName })
      const nameAfterUse = twoScreen && fromLibrary
      if (nameAfterUse) nameCopy.current = copy.draftId
      open({ id: copy.draftId, revision: 0, initial: { ...copy.source, sheets: copy.source.sheets as Sheet[] }, mount: (openRef.current?.mount ?? 0) + 1 })
      setBlocked(false); setLibrary(false); setPublished(''); setRunning(null); runningRequest.current = null
      const date = shortDay(start)
      setMessage(nameAfterUse ? `Copied. Starts ${date}. Name it, check the weights, then publish.`
        : `Copied “${record.source.intake.name}” from ${clientName} into a new draft for ${athleteName}, starting ${date}. Check the weights for ${athleteName}, then save or publish.`)
    } catch { setMessage(templateName ? 'That template could not be copied. Check its sheet in the Library.' : 'That cycle could not be copied. Open it on its own client and check its sheet.') }
  }
  let legacyRecovery = false
  if (excelBetaReview?.nextCycleApi) {
    try { legacyRecovery = Boolean(readCoachExcelBetaPublicationRecovery(ownerSubject, scope)) } catch { legacyRecovery = true }
  }
  const nextClient = excelBetaReview?.nextCycleApi
  const nextCycle = Boolean(nextClient && !legacyRecovery)
  function announceSend(note: string) {
    setPublished(note)
    setMessage('')
  }
  async function readQueuedForPublish() {
    if (!excelBetaReview) return null
    const state = await nextClient?.queuedState?.({ ...scope, expected_gate_epoch: excelBetaReview.gateEpoch })
    return state?.queued ? state : null
  }
  const inlinePublish = twoScreen ? {
    actions: nextCycleActions,
    readQueued: readQueuedForPublish,
    readDraft: (draft: string) => api.read({ ...scope, draft }),
    onQueueChange: () => { void updateRunningAfterPublish() },
    onCancelled: (target: Queued) => { setPublished(''); if (target.draft_id) clearPublished(target.draft_id) },
    onSent: async ({ draft, revision, name, start, status, remaining }: NextCycleSent) => {
      // The preview calls onQueueChange just before onSent, starting the running refresh.
      await Promise.all([...runningRefreshes.current, nextCycleWork.current?.done])
      if (!alive.current) return
      markPublished(draft, revision)
      announceSend(status === 'pending'
        ? remaining ? `Published. ${athleteName} finishes the current cycle first (${remaining} workout${remaining === 1 ? '' : 's'} left). ${name} starts after that.`
          : `Published. ${name} is waiting to start.`
        : `Published. ${name} is on ${athleteName}'s phone${start ? `, starting ${shortDay(start).replace(',', '')}` : ''}.`)
    },
  } : undefined
  const betaReview = excelBetaReview && nextClient && !legacyRecovery ? <CoachExcelNextCyclePreview api={nextClient} inline={inlinePublish} gateEpoch={excelBetaReview.gateEpoch} reviewEpoch={reviewEpoch} autoPreview={publishRequest} autoPublish
    onBusyChange={publishBusyChanged} onNeedsAttention={twoScreen ? undefined : () => setDrawer(true)} onPublished={announceSend}
    athleteName={athleteName} currentProgram={currentProgram}
    input={{ gym, athlete, draft: opened?.id ?? '', expected_revision: opened?.revision ?? 0 }} sourceHash={opened?.sourceHash ?? ''} ownerSubject={ownerSubject}
    recoveryOnly={betaRecoveryOnly} disabled={readOnly || fatal || busy || !opened?.revision || !sourceClean || hasPending || blocked || hasTemplatePending}
    onConflict={() => { clearPublishPreview(); setBlocked(true); setMessage('The saved draft or current program changed. Your edits remain here. Reload the saved draft before previewing again.') }}
    onAccessEnded={allowRecovery => { open(null); edits.current = null; pending.current = null; setDrafts([]); setTemplates([]); setBetaRecoveryOnly(Boolean(allowRecovery)); setFatal(true) }} />
    : excelBetaReview && (!twoScreen || legacyRecovery || betaPublicationPending || betaRecoveryOnly || betaRecoveryError) && <CoachExcelBetaSavedDraftPreview inline={twoScreen} onRecoveryResult={setPublishedRecovery} api={excelBetaReview.previewApi} publishApi={excelBetaReview.publishApi} gateEpoch={excelBetaReview.gateEpoch} reviewEpoch={reviewEpoch}
    input={{ gym, athlete, draft: opened?.id ?? '', expected_revision: opened?.revision ?? 0 }} sourceHash={opened?.sourceHash ?? ''} ownerSubject={ownerSubject}
    recoveryOnly={betaRecoveryOnly || legacyRecovery} disabled={readOnly || fatal || busy || !opened?.revision || !sourceClean || hasPending || blocked || hasTemplatePending}
    onConflict={() => { clearPublishPreview(); setBlocked(true); setMessage('The saved draft or current program changed. Your edits remain here. Reload the saved draft before previewing again.') }}
    onAccessEnded={allowRecovery => { open(null); edits.current = null; pending.current = null; setDrafts([]); setTemplates([]); setBetaRecoveryOnly(Boolean(allowRecovery)); setFatal(true) }} />
  const resultBanner = published && <div className="ccd-published" role="status"><span aria-hidden="true">✓</span><p>{published}</p>{!twoScreen && <button className="ccd-quiet" onClick={() => setDrawer(true)}>Details</button>}<button className="ccd-quiet" aria-label="Dismiss" onClick={() => setPublished('')}>×</button></div>
  if (fatal) return <section className="ccd-workspace"><p role="alert">Draft access ended. Sign in again or return to your client list.</p><button onClick={onBack}>Back to clients</button>{betaRecoveryOnly && betaReview}</section>
  return <section className={twoScreen ? "ccd-workspace ccd-two-screen" : "ccd-workspace"} aria-label="Private cycle drafts">
    {modal}
    {twoScreen && confirmDialog}
    {twoScreen ? <header className="ccb-header">
      <h1>{athleteName}</h1>
      <CoachCycleStrip cycles={cycles} running={stripRunning} progress={progress} today={today} queued={queued} loading={loading} selected={selectedCycle} attempted={attemptedCycle}
        disabled={loading || busy && !autosaving || publishBusy || runningBusy} onSelect={selectCycle}
        headerAction={onConnectApp && <button type="button" className="button outline" onClick={onConnectApp}>Connect app</button>}
        queuedAction={queued?.draft_id && nextCycle && <button type="button" className="ccb-queued-action"
          disabled={busy || publishBusy || runningBusy || betaPublicationPending || runningUnconfirmed || Boolean(betaRecoveryError)}
          onClick={() => nextCycleActions.current?.requestCancel(queued)}>Cancel queued program</button>}
        nowAction={workoutResetApi && stripRunning && <CoachWorkoutReset key={stripRunning.assignment_id}
          api={workoutResetApi} gym={gym} athlete={athlete} athleteName={athleteName} assignment={stripRunning.assignment_id}
          weeks={progress?.weeks ?? 0} done={stripRunning.done}
          disabled={loading || busy || publishBusy || runningBusy}
          onRefresh={async () => { await refreshRunning() }} onCleared={workoutCleared} />} />
      {(listFailed || intakeReadFailed) && <p className="ccd-note">Some cycles could not be loaded. <button disabled={busy || loading || publishBusy || runningBusy} onClick={() => void refresh()}>Refresh drafts</button></p>}
      {drafts.length === 100 && <p className="ccd-note">Showing up to 100 drafts. Older drafts may not be listed.</p>}
    </header> : <>
    <header className="ccd-header">
      <div className="ccd-title"><p className="ccd-crumb">{athleteName} / Training cycle</p><h1>Training cycle · {athleteName}</h1>
        <div className="ccd-picker"><label><span className="ccd-sr">Open cycle</span><select aria-label="Open cycle" value={opened && drafts.some(draft => draft.draft_id === opened.id) ? opened.id : ''} disabled={busy || loading} onChange={event => { if (event.target.value) void load(event.target.value) }}>
          <option value="">{loading ? 'Loading cycles…' : opened && !opened.revision ? 'New cycle (not saved yet)' : drafts.length ? 'Choose a saved cycle' : 'No saved cycles yet'}</option>
          {drafts.map(draft => <option key={draft.draft_id} value={draft.draft_id}>{draftOptionLabel(draft, opened?.id === draft.draft_id && edits.current ? labelFor(edits.current.intake, draft.revision) : names[draft.draft_id])}</option>)}
        </select></label><button disabled={busy} onClick={create}>New cycle draft</button><button className="ccd-quiet" disabled={busy || loading} onClick={() => void refresh()}>Refresh drafts</button></div>
        {listFailed && <p className="ccd-note">Draft list could not be loaded. Refresh drafts to retry.</p>}
        {drafts.length === 100 && <p className="ccd-note">Showing up to 100 drafts. Older drafts may not be listed.</p>}
      </div>
      <div className="ccd-header-actions">{libraryClients ? <button aria-expanded={library} onClick={() => setLibrary(true)}>Library</button> : null}{excelBetaReview ? <button className="ccd-quiet" aria-expanded={drawer} onClick={() => setDrawer(true)}>Publish status</button> : null}<button disabled={busy} onClick={async () => { const permission = leaveEdits(); if (permission === true || await permission) onBack() }}>Back to client</button></div>
    </header>
    <StatusStrip currentProgram={currentProgram} opened={opened ? (edits.current?.intake ?? opened.initial?.intake ?? null) : null} history={athleteHistory ? historyState : null} running={Boolean(running && opened && running.draft_id === opened.id)} />
    </>}
    {running && opened && running.draft_id === opened.id && <RunningNote state={running} twoScreen={twoScreen} />}
    {!twoScreen && <p role="status" className="ccd-message">{message}</p>}
    {!twoScreen && resultBanner}
    {opened && !readOnly && (hasPending || blocked) && <div className="ccd-actions">
      {!twoScreen && hasPending && !blocked && <button disabled={busy} onClick={() => void retryPending()}>Retry unconfirmed save</button>}
      {blocked && <button disabled={busy} onClick={() => void load(opened.id)}>Reload saved draft (discard edits)</button>}
    </div>}
    {twoScreen && <CoachBuilderToolbar sheet={sheet} state={toolbarState}
      autosaving={autosaving || Boolean(toolbarState?.dirty && !blocked && !saveFailed)} saveFailed={saveFailed && !blocked} savedAt={opened?.savedAt}
      onRetrySave={() => void flushAutosave()} published={alreadyPublished}
      publishingTo={publishWork === 'publishing' || runningWork === 'publishing' ? athleteName : undefined}
      busy={loading || busy || publishBusy || runningBusy} saveBlocked={blocked || fatal || saveFailed || hasTemplatePending || betaPublicationPending || runningUnconfirmed || Boolean(betaRecoveryError)}
      onLibrary={libraryClients ? () => setLibrary(true) : undefined}
      onCopy={opened?.previous ? () => copyFromLibrary(opened.previous!, athleteName) : undefined} />}
    {twoScreen && resultBanner}
    {/* Keep recovery mounted outside the editor so it survives switching drafts. */}
    {twoScreen && <div className="ccb-publication-notices">
      {betaReview}
      {publishedRecovery && !legacyRecovery && <p role="status" className="ccd-toolbar-notice">{publishedRecovery}</p>}
    </div>}
    {twoScreen && runningUnconfirmed && <div className="ccd-toolbar-notice ccd-actions" role="alert">
      <p>The update could not be confirmed. Retry the same update to check what reached the phone.</p>
      <button type="button" disabled={busy || runningBusy || publishBusy} onClick={() => void publishRunning(true)}>Retry publish</button>
    </div>}
    {twoScreen && message && <p role="status" className="ccd-toolbar-notice">{message}</p>}
    {twoScreen && resetRefreshFailed && <p className="ccd-note">The running cycle couldn’t be refreshed. <button type="button"
      disabled={loading || busy || publishBusy || runningBusy} onClick={() => void retryResetRefresh()}>Refresh running cycle</button></p>}
    {readOnly && <p className="ccb-readonly">This cycle's dates have passed, so it opens read-only. Use as start for next cycle to reuse it.</p>}
    {opened && <CoachSheetEditorProof key={`${opened.id}:${opened.mount}`} initialDraft={opened.initial} initialClientId={athlete} cycleId={opened.id} clientOptions={[{ id: athlete, name: athleteName }]} localPersistence={false} serverClean={sourceClean} onDraftChange={readOnly ? undefined : draftChanged} onSaveDraft={readOnly ? undefined : save} onFlushAutosave={twoScreen ? flushAutosave : undefined}
      exerciseReference={athleteHistory ? name => <ExercisePastPerformance name={name} state={historyState} layout="table" /> : undefined}
      percentMaxes={percentMaxes} onConvertPercent={readOnly ? undefined : setConversion}
      onSaveMax={twoScreen && !readOnly && saveProgrammingMaxV1 ? saveTrainingMax : undefined}
      onPublishReady={readOnly ? undefined : running && running.draft_id === opened.id
        ? runningApi ? () => void publishRunning() : undefined
        : nextCycle ? () => { setPublished(''); setPublishRequest(value => value + 1) } : undefined} publishBusy={publishBusy || runningBusy} layout={twoScreen ? 'two-screen' : 'workspace'}
      toolbarRef={twoScreen ? sheet : undefined} onToolbarState={twoScreen ? setToolbarState : undefined} readOnly={readOnly}
      shapeLocked={twoScreen && runningSelected ? 'This program is running, so its weeks and training days stay as sent. Start a new cycle to change them.' : undefined}
      completedWorkouts={opened.completed} exerciseByWeek={EXERCISE_BY_WEEK} />}
    {conversion && <CoachConvertPercentDialog {...conversion} onClose={() => setConversion(null)}
      apply={changes => { conversion.apply(changes); setConversion(null) }} />}
    {/* The legacy drawer hides the panel while leaving any retained request mounted. */}
    {!twoScreen && excelBetaReview && <><div className={drawer || betaPublicationPending || Boolean(betaRecoveryError) ? 'ccd-scrim open' : 'ccd-scrim'} onClick={() => { if (!betaPublicationPending) setDrawer(false) }} />
      <aside className={drawer || betaPublicationPending || Boolean(betaRecoveryError) ? 'ccd-publish ccd-drawer open' : 'ccd-publish ccd-drawer'} aria-label="Publish details" inert={!(drawer || betaPublicationPending || Boolean(betaRecoveryError))}>
        <div className="ccd-drawer-head"><h2>Publish details</h2><button onClick={() => setDrawer(false)}>Back to sheet</button></div>{betaReview ?? <p>Publishing is unavailable for this cycle.</p>}</aside></>}
    {library && libraryClients && <CoachCycleLibraryDrawer api={api} erasedApi={erasedAthleteDraftApi} gym={gym} clients={libraryClients}
      targetName={athleteName} onUse={(record, clientName) => copyFromLibrary(record, clientName, true)}
      libraryTemplateApi={libraryTemplateApi} onEditTemplate={onEditLibraryTemplate}
      onUseTemplate={record => { void copyFromLibrary(record, 'Library', true, record.name) }} onClose={() => setLibrary(false)} />}
    {opened && <div className="ccd-danger-zone"><button className="ccd-quiet ccd-danger" disabled={busy || opened.revision < 1 || hasPending || blocked || Boolean(publicationRecovery) || Boolean(publicationRecoveryError) || betaPublicationPending || Boolean(betaRecoveryError)} onClick={() => void remove()}>{twoScreen ? 'Delete this draft' : 'Delete private draft'}</button>{!twoScreen && <span>{opened.revision ? `Saved revision ${opened.revision}` : 'Not saved yet'}</span>}</div>}
    {templateApi && !readOnly && <details className="ccd-library ccd-templates"><summary>Reusable cycle templates</summary><section aria-label="Reusable cycle templates">
      <h2>Reusable cycle templates</h2><p>Your private templates are available across clients in this gym. Check reusable instructions for client-specific information.</p>
      <div className="ccd-actions"><button disabled={busy || templateLoading} onClick={() => void refreshTemplates()}>Refresh templates</button><button disabled={busy || !opened?.revision || hasPending || blocked || hasTemplatePending} onClick={saveTemplate}>Save saved cycle as template</button>{hasTemplatePending && <button disabled={busy} onClick={() => { if (templatePending.current) void runTemplateMutation(templatePending.current) }}>Retry unconfirmed template change</button>}</div>
      {templateLoading ? <p>Loading templates…</p> : templateFailed ? <p>Template list could not be loaded. Refresh templates to retry.</p> : !templates.length ? <p>No reusable templates saved.</p> : <>
        <label>Reusable template<select value={selectedTemplate} disabled={busy || hasTemplatePending} onChange={event => setSelectedTemplate(event.target.value)}><option value="">Choose a template</option>{templates.map(template => <option key={template.template_id} value={template.template_id}>{template.name}</option>)}</select></label>
        <div className="ccd-template-fields"><label>New cycle name<input value={targetName} disabled={busy} placeholder="Use template name" onChange={event => setTargetName(event.target.value)} /></label><label>Template copy start date<input type="date" required value={targetDate} disabled={busy} onChange={event => setTargetDate(event.target.value)} /></label><label>Template copy default unit<select value={targetUnit} disabled={busy} onChange={event => setTargetUnit(event.target.value as '' | 'lb' | 'kg')}><option value="">Choose unit</option><option value="lb">lb</option><option value="kg">kg</option></select></label></div>
        <p>Copies go to {athleteName}. Choose the date and unit explicitly. Unitless weight numbers stay unchanged and use the selected unit; percentage bases and interpretations need a fresh review.</p>
        <div className="ccd-actions"><button disabled={busy || !selectedTemplate || !targetDate || !targetUnit || hasTemplatePending || hasPending || blocked} onClick={() => void applyTemplate()}>Apply template to {athleteName}</button><button disabled={busy || !selectedTemplate || hasTemplatePending} onClick={deleteTemplate}>Delete reusable template</button></div>
      </>}
      {templates.length === 100 && <p>Showing up to 100 templates. Older templates may not be listed.</p>}
    </section></details>}
    {!readOnly && !excelBetaReview && excelPreviewApi && <CoachExcelSavedDraftPreview api={excelPreviewApi} publishApi={excelPublishApi} reviewEpoch={reviewEpoch}
      input={{ gym, athlete, draft: opened?.id ?? '', expected_revision: opened?.revision ?? 0 }} sourceHash={opened?.sourceHash ?? ''} ownerSubject={ownerSubject}
      disabled={busy || !opened?.revision || !sourceClean || hasPending || blocked || hasTemplatePending}
      onConflict={() => { clearPublishPreview(); setBlocked(true); setMessage('The saved draft or current program changed. Your edits remain here. Reload the saved draft before previewing again.') }}
      onAccessEnded={() => { open(null); edits.current = null; pending.current = null; setDrafts([]); setTemplates([]); setFatal(true) }} />}
    {!readOnly && publishPreviewApi && <section className="ccd-library ccd-publish-preview" aria-label="Server cycle preview">
      <h2>Server cycle preview</h2><p>Preview only · publishing unavailable. The server checks the saved worksheet without changing athlete programs.</p>
      <button disabled={busy || !opened?.revision || !sourceClean || hasPending || blocked || hasTemplatePending} onClick={() => void previewSavedCycle()}>Preview saved cycle on server</button>
      {!opened?.revision && <p>Open or save a private draft before requesting a preview.</p>}
      {Boolean(opened?.revision) && !sourceClean && <p>Save and verify the current worksheet edits before requesting a server preview.</p>}
      {previewLoading && <p>Checking the saved draft revision…</p>}
      {previewNotice && <p>{previewNotice}</p>}
      {previewError && <div role="alert"><strong>{previewError.source ? <>{previewError.source.sheet}!{previewError.source.address}{previewError.source.day ? ` · ${previewError.source.day} · week ${previewError.source.week}` : ''}</> : previewError.location ?? 'Saved cycle'}: </strong>{previewError.message}</div>}
      {publishPreview && <CoachCycleServerPreview preview={publishPreview} />}
    </section>}
    {publicationRecoveryError && <p role="alert">{publicationRecoveryError} Publication and draft deletion remain unavailable in this browser.</p>}
    {publicationRecovery && commitV2Api && (readOnly || !opened?.revision || opened.id !== publicationRecovery.draft) && <section className="ccd-library" aria-label="Retained cycle publication recovery"><h2>Recover an earlier publication request</h2><p>This request remains tied to its original client and draft, even if that draft is no longer in the list. Check its historical status before taking another publication action.</p><CoachCycleV2Publish key={`${publicationRecovery.owner}:${publicationRecovery.draft}`} api={commitV2Api} openPending={openPending} scope={publicationRecovery} review={null} onReviewInvalidated={() => clearPublishPreview()} onAccessEnded={() => { open(null); setFatal(true) }} /></section>}
    {!readOnly && !publicationRecoveryError && previewV2Api && ownerSubject && opened?.revision && (!publicationRecovery || publicationRecovery.draft === opened.id) && Number.isSafeInteger(previewV2AdmissionVersion) && Number(previewV2AdmissionVersion) > 0 && <CoachCycleV2Review key={reviewEpoch} api={previewV2Api} commitApi={commitV2Api} openPending={openPending} onPendingStored={() => setPublicationTick(value => value + 1)}
      input={{ gym, athlete, draft: opened?.id ?? '', expected_revision: opened?.revision ?? 0, expected_admission_version: previewV2AdmissionVersion! }}
      ownerSubject={ownerSubject} sourceHash={opened?.sourceHash ?? ''} disabled={busy || !opened?.revision || !sourceClean || hasPending || blocked || hasTemplatePending}
      onConflict={() => { clearPublishPreview(); setBlocked(true); setMessage('The saved source, pilot scope or assignment changed. Reload the saved draft before reviewing again.') }}
      onAccessEnded={() => { open(null); edits.current = null; pending.current = null; setDrafts([]); setTemplates([]); setFatal(true) }} />}
  </section>
}
type DraftLabel = { name: string; weeks: number; days: string[]; start: string; revision: number }
const labelFor = (intake: CoachSheetDraft['intake'], revision: number): DraftLabel => ({ name: intake.name, weeks: intake.weeks, days: intake.days, start: intake.start, revision })
const shortDay = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
function draftOptionLabel(draft: CoachCycleDraftSummary, label?: DraftLabel) {
  const saved = new Date(draft.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return label ? `${label.name || 'Untitled cycle'} · ${label.weeks} ${label.weeks === 1 ? 'week' : 'weeks'} · starts ${shortDay(label.start)} · saved ${saved}`
    : `Draft saved ${saved} · revision ${draft.revision}`
}

/** What the athlete is on now, what is open here, and their last logged workout. */
function StatusStrip({ currentProgram, opened, history, running = false }: { currentProgram?: CoachCycleDraftWorkspaceProps['currentProgram']; opened: CoachSheetDraft['intake'] | null; history: AthleteHistoryState | null; running?: boolean }) {
  const latest = history?.status === 'ready' ? [...history.history.sessions].sort((a, b) => b.completed_at.localeCompare(a.completed_at))[0] : null
  const dates = currentProgram?.startOn && currentProgram.endOn ? `${shortDay(currentProgram.startOn)} – ${shortDay(currentProgram.endOn)}` : null
  return <div className="ccd-status" role="group" aria-label="Program status">
    <div><small>ACTIVE NOW</small><strong>{currentProgram?.name ?? 'No active program'}</strong><span>{dates ?? (currentProgram ? 'Dates not available' : 'Nothing is being delivered right now')}</span></div>
    <div><small>THIS DRAFT</small><strong>{opened?.name || 'No cycle open'}</strong><span>{opened ? `${opened.weeks} ${opened.weeks === 1 ? 'week' : 'weeks'} · ${opened.days.map(day => day.slice(0, 3)).join(', ')} · ${running ? `running since ${shortDay(opened.start)}` : `starts ${shortDay(opened.start)} once published`}` : 'Choose a saved cycle or start a new one'}</span></div>
    <div><small>LAST WORKOUT</small><strong>{latest ? shortDay(latest.completed_at.slice(0, 10)) : history?.status === 'loading' ? 'Loading…' : history ? 'None logged yet' : 'Not available'}</strong><span>{latest ? latest.exercises.map(item => item.name).slice(0, 3).join(' · ') : history?.status === 'error' ? 'Could not load recent sessions' : ''}</span></div>
  </div>
}

/** Running program: what is locked, what the athlete opened recently, and offline finishes. */
function RunningNote({ state, twoScreen }: { state: Running; twoScreen: boolean }) {
  const offline = state.done.filter(item => item.earlier_version)
  return <div className="ccd-running" role="note" aria-label="Running program">
    {twoScreen ? <p><strong>Running now.</strong> Changes go to the workouts not done yet.</p> : <p><strong>Running program.</strong> {state.done.length ? `${state.done.length} ${state.done.length === 1 ? 'workout is' : 'workouts are'} done and locked (grey). ` : 'No workouts done yet. '}Publish updates the workouts still to come; done ones never change.</p>}
    {state.opened.length > 0 && <p className="ccd-running-warn">Opened in the last 3 hours, may be in progress: {state.opened.map(dayLabel).join(', ')}.</p>}
    {offline.map(item => <p key={`${item.week}:${item.weekday}`} className="ccd-running-offline">{dayLabel(item)}: done offline from the earlier version.</p>)}
  </div>
}

function blockedError(error: unknown) {
  return error instanceof CoachCycleDraftError && ['revision_conflict', 'deleted', 'not_found', 'request_reused', 'access_denied', 'session_expired'].includes(error.code)
}
