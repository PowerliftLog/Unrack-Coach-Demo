import { createCoachLibraryTemplateApi } from './lib/coach-library-template-api'
import { createCoachExcelNextCycleApi } from './lib/coach-excel-next-cycle-client'
import { createCoachExcelBetaDraftApi } from './lib/coach-excel-beta-draft-api'
import { createCoachExcelBetaPreviewApi } from './lib/coach-excel-beta-preview-api'
import { createCoachExcelBetaPublishApi } from './lib/coach-excel-beta-publish-api'
import { clearCoachExcelPublicationPendingOwner, hasCoachExcelPublicationPendingOwner } from './coach-excel-publication-recovery'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import App, { ThemeToggle } from './App'
import ConnectedCoachApp from './ConnectedCoachApp'
import { useConfirm } from './ConfirmDialog'
import { authDestination, useAuth } from './lib/auth'
import { appMode, coachExcelNextCycleEnabled, coachExcelBetaEnabled, coachExcelBetaGateEpoch, phase5CorrectionBackendEnabled, phase55AssignmentLifecycleEnabled, phase55DashboardReadsEnabled, phase6ProgramArchiveEnabled, pwaPairingEnabled } from './lib/config'
import { createConnectedCoachApi, CoachApiError, type CoachSetupStatusV1 } from './lib/coach-api'
import { createPwaPairingCoachApi } from './lib/pwa-pairing-api'
import { applyTheme, type Theme } from './lib/theme'
import { WorkoutRecoveryPrincipalContext, WorkoutRecoveryEpochContext } from './lib/workout-recovery-context'
import { countWorkoutRecovery, getWorkoutRecoveryEpoch, revokeWorkoutRecovery } from './lib/workout-recovery'

type SetupDraft = { subject: string; name: string; workspace: string; submitted: { gym_name: string; coach_display_name: string } | null }

export default function Root() {
  const [cleanupSubjects, setCleanupSubjects] = useState<string[]>([])
  const retryCleanup = () => {
    const remaining = cleanupSubjects.filter(subject => {
      const backupsRemoved = revokeWorkoutRecovery(subject)
      const excelPublicationRemoved = clearCoachExcelPublicationPendingOwner(subject)
      return !backupsRemoved || !excelPublicationRemoved
    })
    setCleanupSubjects(remaining)
  }
  return <>
    {cleanupSubjects.length > 0 && <aside className="workspace-error" role="alert"><p>Some draft or publication recovery records could not be removed from this browser. Retry to finish removing them.</p><button className="button outline" onClick={retryCleanup}>Retry removing device recovery</button></aside>}
    <AuthenticatedRoot onCleanupFailure={subject => setCleanupSubjects(subjects => subjects.includes(subject) ? subjects : [...subjects, subject])} />
  </>
}

function AuthenticatedRoot({ onCleanupFailure }: { onCleanupFailure(subject: string): void }) {
  const auth = useAuth()
  const setupDraft = useRef<SetupDraft | null>(null)
  const subject = auth.session?.user?.id ?? null
  const recoverySession = useRef<{ subject: string; epoch: string | null } | null>(null)
  if (!subject) recoverySession.current = null
  else if (recoverySession.current?.subject !== subject) recoverySession.current = { subject, epoch: getWorkoutRecoveryEpoch(subject) }
  if (auth.status === 'signed-out' || auth.signOutPending || auth.status === 'unavailable') setupDraft.current = null
  if (subject && setupDraft.current?.subject !== subject) setupDraft.current = { subject, name: '', workspace: '', submitted: null }
  const [theme, setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const destination = authDestination(appMode, auth.status === 'loading' || auth.status === 'recovering', Boolean(auth.session))
  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next, document.documentElement, window.localStorage)
    setTheme(next)
  }

  if (destination === 'demo') return <App />
  if (auth.status === 'unavailable') return <AccessFrame theme={theme} onToggleTheme={toggleTheme}><section className="signin-panel" role="alert"><p className="eyebrow">UNRACK COACH</p><h1>Browser storage is required.</h1><p>{auth.error}</p></section></AccessFrame>
  if (destination === 'workspace' && auth.session && subject) return <WorkoutRecoveryPrincipalContext.Provider value={subject}><WorkoutRecoveryEpochContext.Provider value={recoverySession.current?.epoch ?? null}><ConnectedWorkspace key={subject} draft={setupDraft.current!} email={auth.session.user?.email ?? ''} getAccessToken={auth.getAccessToken} onSessionExpired={auth.recoverSession} onSignOut={() => void auth.signOut()} onCleanupFailure={onCleanupFailure} theme={theme} onToggleTheme={toggleTheme} /></WorkoutRecoveryEpochContext.Provider></WorkoutRecoveryPrincipalContext.Provider>
  if (destination === 'workspace' && !subject) return <AccessFrame theme={theme} onToggleTheme={toggleTheme}><section className="signin-panel"><h1>We could not verify your account.</h1><p role="alert">Sign out and sign in again to continue.</p><button className="text-button" onClick={() => void auth.signOut()}>Sign out</button></section></AccessFrame>
  if (destination === 'loading') {
    return <AccessFrame theme={theme} onToggleTheme={toggleTheme}><section className="signin-panel" role="status"><p className="eyebrow">UNRACK COACH</p><h1>{auth.signOutPending ? 'Signing out…' : 'Checking your session…'}</h1><p>{auth.error ?? (auth.signOutPending ? 'Clearing this browser session.' : 'Confirming your secure Supabase session.')}</p>{auth.status === 'recovering' && auth.error && <button className="button primary" onClick={() => void (auth.signOutPending ? auth.signOut() : auth.retryRecovery())}>{auth.signOutPending ? 'Retry sign out' : 'Retry session check'}</button>}</section></AccessFrame>
  }
  return <ConnectedSignIn notice={auth.notice} error={auth.error} onMagicLink={auth.sendMagicLink} onPassword={auth.signInWithPassword} theme={theme} onToggleTheme={toggleTheme} />
}

function AccessFrame({ children, theme, onToggleTheme }: { children: ReactNode; theme: Theme; onToggleTheme: () => void }) {
  return <main className="access-screen"><div className="access-theme-control"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>{children}</main>
}

function ConnectedWorkspace({ draft, email, getAccessToken, onSessionExpired, onSignOut, onCleanupFailure, theme, onToggleTheme }: { draft: SetupDraft; email: string; getAccessToken(): Promise<string | null>; onSessionExpired(failedAccessToken: string | null): Promise<boolean>; onSignOut(): void; onCleanupFailure(subject: string): void; theme: Theme; onToggleTheme: () => void }) {
  const { confirm, confirmDialog } = useConfirm()
  const [status, setStatus] = useState<CoachSetupStatusV1 | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [name, setName] = useState(draft.name)
  const [workspace, setWorkspace] = useState(draft.workspace)
  const active = useRef(true)
  const generation = useRef(0)
  const handleSessionExpired = useCallback((failedAccessToken: string | null) => { void onSessionExpired(failedAccessToken) }, [onSessionExpired])
  const api = useMemo(() => Object.assign(
    createConnectedCoachApi({ mode: 'connected', baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, onSessionExpired: handleSessionExpired }),
    createPwaPairingCoachApi({ baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken }),
  ), [getAccessToken, handleSessionExpired])
  const cycleDraftApi = useMemo(() => coachExcelBetaEnabled && coachExcelBetaGateEpoch !== null
    ? createCoachExcelBetaDraftApi({ expectedGateEpoch: coachExcelBetaGateEpoch, baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, onSessionExpired: handleSessionExpired })
    : null, [getAccessToken, handleSessionExpired, draft.subject])
  const libraryTemplateApi = useMemo(() => coachExcelBetaEnabled && coachExcelBetaGateEpoch !== null
    ? createCoachLibraryTemplateApi({ baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, onSessionExpired: handleSessionExpired })
    : null, [getAccessToken, handleSessionExpired, draft.subject])
  const cycleExcelBetaReview = useMemo(() => coachExcelBetaEnabled && coachExcelBetaGateEpoch !== null
    ? { ...(coachExcelNextCycleEnabled ? { nextCycleApi: createCoachExcelNextCycleApi({ baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, getOwnerSubject: () => draft.subject, onSessionExpired: handleSessionExpired }) } : {}), gateEpoch: coachExcelBetaGateEpoch, previewApi: createCoachExcelBetaPreviewApi({ baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, getOwnerSubject: () => draft.subject, onSessionExpired: handleSessionExpired }),
      publishApi: createCoachExcelBetaPublishApi({ baseUrl: import.meta.env.VITE_COACH_API_URL, getAccessToken, getOwnerSubject: () => draft.subject, onSessionExpired: handleSessionExpired }) }
    : null, [getAccessToken, handleSessionExpired, draft.subject])
  const checkStatus = useCallback(async () => {
    const epoch = ++generation.current
    setChecking(true)
    try {
      const next = await api.getCoachSetupStatusV1()
      if (!active.current || epoch !== generation.current) return null
      setStatus(next)
      setError(null)
      return next
    } catch {
      if (active.current && epoch === generation.current) setError('We could not check your workspace. Check your connection and try again.')
      return null
    } finally { if (active.current && epoch === generation.current) setChecking(false) }
  }, [api, draft])
  useEffect(() => { active.current = true; void checkStatus(); return () => { active.current = false; generation.current += 1 } }, [checkStatus])
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting || checking || status?.state !== 'eligible') return
    const input = draft.submitted ?? { gym_name: workspace.trim(), coach_display_name: name.trim() }
    if (!input.gym_name || !input.coach_display_name) { setError('Enter your name and a business or workspace name.'); return }
    draft.submitted = input
    setSubmitting(true); setError(null)
    try {
      const rows = await api.bootstrapOwnerGym(input)
      if (!rows[0]) throw new Error('Empty setup response')
      if (!active.current) return
      await checkStatus()
    } catch (cause) {
      if (!active.current) return
      // A lost response may have committed. Read authority before another write.
      const reconciled = await checkStatus()
      if (!active.current) return
      if (reconciled?.state === 'eligible') {
        const definitive = cause instanceof CoachApiError && (cause.status === 400 || cause.status === 422)
        if (definitive) draft.submitted = null
        setError(definitive ? 'Check both names and try again. Each name can contain up to 120 characters.'
          : 'We could not confirm creation yet. Your submitted details are kept. Retry with the same details or check the workspace again.')
      }
    } finally { if (active.current) setSubmitting(false) }
  }
  const explicitSignOut = async () => {
    const subject = draft.subject
    try {
      const publicationPending = hasCoachExcelPublicationPendingOwner(subject)
      if (publicationPending && !(await confirm({
        title: 'Sign out while a cycle may still be sending?',
        body: 'A cycle send may still finish. Check its status before you sign out. Signing out removes this browser’s record of the request.',
        confirmLabel: 'Sign out',
        cancelLabel: 'Stay signed in',
      }))) return
    } catch { /* Cleanup below reports an unreadable browser recovery record. */ }
    if (!active.current) return
    const backups = countWorkoutRecovery(subject)
    if (backups > 0 && !(await confirm({
      title: 'Sign out and remove draft backups?',
      body: `This removes ${backups} workout draft backup${backups === 1 ? '' : 's'} from this browser. Saved workouts are unaffected.`,
      confirmLabel: 'Sign out',
      cancelLabel: 'Stay signed in',
    }))) return
    if (!active.current) return
    if (!revokeWorkoutRecovery(subject)) onCleanupFailure(subject)
    if (!clearCoachExcelPublicationPendingOwner(subject)) onCleanupFailure(subject)
    onSignOut()
  }
  if (status?.state === 'workspace') return <>{confirmDialog}<ConnectedCoachApp api={api} cycleDraftApi={cycleDraftApi} libraryTemplateApi={libraryTemplateApi} cycleExcelBetaReview={cycleExcelBetaReview} cycleOwnerSubject={draft.subject} coachDisplayName={status.coach_display_name ?? undefined} onCoachNameSaved={value => setStatus(current => current ? { ...current, coach_display_name: value } : current)} onSignOut={explicitSignOut} theme={theme} onToggleTheme={onToggleTheme} enablePhase5Corrections={phase5CorrectionBackendEnabled} enablePhase55DashboardReads={phase55DashboardReadsEnabled} enablePhase55AssignmentLifecycle={phase55AssignmentLifecycleEnabled} enablePhase6ProgramArchive={phase6ProgramArchiveEnabled} enablePwaPairing={pwaPairingEnabled} /></>
  return <AccessFrame theme={theme} onToggleTheme={onToggleTheme}><section className="signin-panel connected-setup">
    {confirmDialog}
    <div className="brand"><span>UNRACK</span><small>COACH</small></div>
    {status?.state === 'unavailable' ? <><h1>Workspace access is unavailable.</h1><p>This account cannot create a workspace right now. Use your invited account or contact the person who arranged your access.</p></>
      : status === null && checking ? <><h1>Checking your workspace…</h1><p role="status">Getting your workspace ready.</p></>
      : status?.state === 'eligible' ? <><h1>Create your workspace.</h1><p>Two details to get started. You can change them later in Workspace settings.</p>
        {email && <p className="setup-email">Signed in as {email}</p>}
        <form onSubmit={submit}>
          <label>Your name<input required maxLength={120} name="coach_display_name" autoComplete="name" value={name} disabled={submitting || checking || Boolean(draft.submitted)} onChange={event => { setName(event.target.value); draft.name = event.target.value }} /></label>
          <label>Business or workspace name<input required maxLength={120} name="gym_name" autoComplete="organization" value={workspace} disabled={submitting || checking || Boolean(draft.submitted)} aria-describedby="workspace-name-help" onChange={event => { setWorkspace(event.target.value); draft.workspace = event.target.value }} /></label>
          <p id="workspace-name-help">Your coaching business, gym, or your own name.</p>
          <button className="button primary" disabled={submitting || checking || !name.trim() || !workspace.trim()}>{submitting ? 'Creating workspace…' : checking ? 'Checking setup…' : 'Create workspace'}</button>
        </form></> : <h1>Let’s get your workspace ready.</h1>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {!checking && (error || draft.submitted) && <button className="button outline" disabled={submitting} onClick={() => void checkStatus()}>Check workspace again</button>}
    <button className="text-button" disabled={submitting} onClick={explicitSignOut}>Sign out</button>
  </section></AccessFrame>
}

function ConnectedSignIn({ notice, error, onMagicLink, onPassword, theme, onToggleTheme }: { notice: string | null; error: string | null; onMagicLink(email: string): Promise<void>; onPassword(email: string, password: string): Promise<void>; theme: Theme; onToggleTheme: () => void }) {
  const [submitting, setSubmitting] = useState(false)
  const [passwordMode, setPasswordMode] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    if (!email) return
    setSubmitting(true)
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    try { passwordMode ? await onPassword(email, password) : await onMagicLink(email) } finally { setSubmitting(false) }
  }

  return <AccessFrame theme={theme} onToggleTheme={onToggleTheme}><form className="signin-panel" onSubmit={submit}>
    <div className="brand"><span>UNRACK</span><small>COACH</small></div>
    <p className="eyebrow">UNRACK COACH</p>
    <h1>Sign in to UNRACK Coach.</h1>
    <p>Use the email address invited to UNRACK Coach.</p>
    <label>Email<input required name="email" type="email" autoComplete="email" placeholder="you@gym.com" /></label>
    {passwordMode && <label>Password<input required name="password" type="password" autoComplete="current-password" minLength={8} /></label>}
    <button className="button primary" disabled={submitting}>{submitting ? (passwordMode ? 'Signing in securely…' : 'Sending secure link…') : (passwordMode ? 'Sign in with password →' : 'Email me a sign-in link →')}</button>
    <button type="button" className="text-button" onClick={() => setPasswordMode(mode => !mode)}>{passwordMode ? 'Use a magic link instead' : 'Use a password instead'}</button>
    {notice && <p className="auth-notice" role="status">{notice}</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
  </form></AccessFrame>
}
