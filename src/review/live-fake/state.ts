import { clearCoachExcelPublicationPendingOwner } from '../../coach-excel-publication-recovery'
import type { State } from './model'
import { athleteIds, coachAccount, fixtureId, seedLibraryTemplates, seedState } from './seed'

export const stateKey = 'unrack-live-fake-v2'

function restoreState(saved: string): State {
  const state: Omit<State, 'fixtureVersion'> & Partial<Pick<State, 'fixtureVersion'>> = JSON.parse(saved)
  if (state.fixtureVersion === undefined) {
    // Earlier sends could mark every done day as offline. Only the original QA fixture had offline results.
    for (const athlete of Object.values(state.athletes)) {
      const program = athlete.running
      if (!program) continue
      for (const row of program.workouts) {
        row.earlierVersion = athlete.id === athleteIds.qa && program.draft === fixtureId(21)
          && row.week_ordinal === 2 && row.state === 'completed'
      }
    }
  }
  return { ...state, fixtureVersion: 3, libraryTemplates: state.libraryTemplates ?? seedLibraryTemplates() }
}

export function createLiveStore(storage?: Pick<Storage, 'getItem' | 'setItem'>, {
  seed = seedState, key = stateKey, restore = restoreState,
}: { seed?: () => State; key?: string; restore?: (saved: string) => State } = {}) {
  let current: State
  try {
    const saved = storage?.getItem(key)
    current = saved ? restore(saved) : seed()
    if (!saved) storage?.setItem(key, JSON.stringify(current))
  } catch { current = seed() }
  return {
    read: () => current,
    write(next: State) {
      storage?.setItem(key, JSON.stringify(next))
      current = next
    },
    reset() { this.write(seed()) },
  }
}

export type LiveStore = ReturnType<typeof createLiveStore>
let browserStore: LiveStore | undefined

export function liveStore() {
  if (browserStore) return browserStore
  const storage = window.sessionStorage
  if (storage.getItem(stateKey) === null && storage.getItem('unrack-live-fake-v1') !== null) {
    // The earlier fixture's request IDs cannot recover publications in the new store.
    clearCoachExcelPublicationPendingOwner(coachAccount.subject)
  }
  return browserStore = createLiveStore(storage)
}

export function resetLiveFake() {
  liveStore().reset()
  clearCoachExcelPublicationPendingOwner(coachAccount.subject)
}
