import { clearCoachExcelPublicationPendingOwner } from '../coach-excel-publication-recovery'
import { localToday } from '../lib/local-date'
import { revokeWorkoutRecovery } from '../lib/workout-recovery'
import { liveFakeFetch, seedQueuedRecovery } from '../review/live-fake/install'
import type { State } from '../review/live-fake/model'
import { coachAccount } from '../review/live-fake/seed'
import { createLiveStore } from '../review/live-fake/state'
import { seedSupabaseSession } from '../review/live-fake/supabase'
import { demoAthleteIds, demoQueueRequest, demoWeek, seedDemoState } from './demo-seed'

const key = 'unrack-showcase-workspace-v2'
const signedOutKey = 'unrack-showcase-signed-out'

function clearRecovery() {
  const publication = clearCoachExcelPublicationPendingOwner(coachAccount.subject)
  const workouts = revokeWorkoutRecovery(coachAccount.subject)
  return publication && workouts
}

// Browsers with blocked or full site storage throw here. Production auth needs storage,
// so the demo gives this page a temporary one instead. Returns false when it did.
function ensureStorage() {
  let works = true
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const probe = '__unrack_demo_probe__'
      window[name].setItem(probe, probe)
      window[name].removeItem(probe)
    } catch {
      works = false
      const values = new Map<string, string>()
      const memory: Storage = {
        get length() { return values.size },
        key: index => [...values.keys()][index] ?? null,
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => { values.set(key, String(value)) },
        removeItem: key => { values.delete(key) },
        clear: () => { values.clear() },
      }
      Object.defineProperty(window, name, { configurable: true, value: memory })
    }
  }
  return works
}

function installDemo() {
  const today = localToday()
  const week = demoWeek(today)
  const events = new EventTarget()
  let persistent = ensureStorage()
  let stale = false
  let signedOut = false
  function storageFailed() {
    persistent = false
    events.dispatchEvent(new Event('change'))
  }
  const store = createLiveStore({
    getItem(key) {
      try {
        const saved = window.localStorage.getItem(key)
        if (!saved) return null
        try {
          const { week: savedWeek, state } = JSON.parse(saved) as { week: string; state: State }
          if (savedWeek === week && state?.fixtureVersion === 3
            && state.athletes && state.settings?.workspace && state.settings?.coach
            && state.publications && state.libraryTemplates && state.receipts && state.competition
            && [state.catalog, state.maxReports, state.trackingRequests].every(Array.isArray)
            && Object.values(state.athletes).every(athlete => athlete?.profile?.name && athlete.drafts && Array.isArray(athlete.history))) {
            return JSON.stringify(state)
          }
        } catch { /* An unreadable save starts over from the demo fixtures. */ }
        clearRecovery()
      } catch { storageFailed() }
      return null
    },
    setItem(key, value) {
      if (!persistent || stale) return
      try { window.localStorage.setItem(key, JSON.stringify({ week, state: JSON.parse(value) })) }
      catch { storageFailed() }
    },
  }, { key, seed: () => seedDemoState(today), restore: saved => JSON.parse(saved) as State })

  const unhandled = window.__liveFakeUnhandled = []
  window.fetch = liveFakeFetch({
    origin: location.origin, request: window.fetch.bind(window), store, unhandled,
    onSignOut: () => {
      signedOut = true
      // Sign-out still works if the marker cannot be written for the next visit.
      try { window.localStorage.setItem(signedOutKey, '1') } catch { /* Current visit only. */ }
    },
  })
  try {
    signedOut = window.localStorage.getItem(signedOutKey) !== null
    seedSupabaseSession(window.localStorage, { getItem: () => signedOut ? '1' : null })
  } catch { /* The app displays a storage error if auth cannot start. */ }
  if (!signedOut) {
    try { seedQueuedRecovery(store, demoAthleteIds.marcus, demoQueueRequest) } catch { /* Recovery storage is unavailable. */ }
  }

  // Another tab saved, reset, reopened or signed out. This tab's copy is old, so it
  // stops saving and loads the current one. Loading saves only when nothing is stored, so tabs don't ping-pong.
  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== key && event.key !== signedOutKey) return
    stale = true
    location.reload()
  })

  return {
    persistent: () => persistent,
    subscribe(listener: () => void) {
      events.addEventListener('change', listener)
      return () => events.removeEventListener('change', listener)
    },
    reopen() {
      window.localStorage.removeItem(signedOutKey)
      openHome()
    },
    reset() {
      if (persistent) window.localStorage.removeItem(key)
      else {
        // A write may have failed even though an older save can still be removed.
        try { window.localStorage.removeItem(key) } catch { /* Memory-only workspace. */ }
      }
      if (!clearRecovery() && persistent) throw new Error('Demo recovery could not be cleared.')
      try { window.localStorage.removeItem(signedOutKey) } catch (error) { if (persistent) throw error }
      openHome()
    },
  }
}

function openHome() {
  const url = new URL(location.href)
  url.searchParams.delete('tab')
  url.searchParams.delete('athlete')
  history.replaceState(null, '', url)
  location.reload()
}

export type DemoRuntime = ReturnType<typeof installDemo>

export async function startDemo() {
  const runtime = installDemo()
  // The production Supabase client captures fetch at import time.
  const { mountDemo } = await import('./PublicDemo')
  mountDemo(runtime)
}
