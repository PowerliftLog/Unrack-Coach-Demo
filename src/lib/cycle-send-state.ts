import type { CoachCycleQueuedState } from './coach-excel-next-cycle-api'

export type Queued = Extract<CoachCycleQueuedState, { queued: true }>
export const queuedDraftId = (queue: Queued | null | undefined) => queue?.draft_id ?? null

type CycleSendState = 'live' | 'live-unsent' | 'sent' | 'sent-unsent' | 'draft'
export function cycleSendState({ kind, revision, published }: {
  kind: 'running' | 'queued' | 'draft'
  revision?: number
  published?: number | null
}): CycleSendState {
  const unsent = revision !== undefined && published != null && revision > published
  if (kind === 'running') return unsent ? 'live-unsent' : 'live'
  if (kind === 'queued') return unsent ? 'sent-unsent' : 'sent'
  return 'draft'
}
