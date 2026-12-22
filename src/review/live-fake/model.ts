import type { CoachLibraryTemplateRecord } from '../../lib/coach-library-template-api'
import type { AthleteScheduleWorkout } from '../../AthleteSchedulePanel'
import type { AthleteProfileV1, CoachAthleteNotesV1, CoachMaxReportV1, CoachPersonalTrackingRequestV2, ProgrammingMaxRecordV1, SystemTrackedExerciseV1, TrackedExerciseV1, WorkspaceSettingsV1 } from '../../lib/coach-api'
import type { CoachCycleDraftRecord } from '../../lib/coach-cycle-draft-api'
import type { CoachCyclePreviewV2Item } from '../../lib/coach-cycle-preview-v2-api'
import type { CoachExcelNextCyclePublishResult, CoachExcelNextCycleLastError } from '../../lib/coach-excel-next-cycle-api'

export type Workout = AthleteScheduleWorkout & {
  activityId: string; sessionId: string; performedAt: string | null; openedAt: string | null
  // The performed session used a different prescription for this day.
  earlierVersion: boolean; logged: boolean; items: CoachCyclePreviewV2Item[]
}
export type Program = {
  id: string; assignment: string; draft: string; revision: number; revisionId: string; release: string
  restartOn?: string
  source: CoachCycleDraftRecord['source']; publishedAt: string; workouts: Workout[]
}
export type Publication = {
  result: CoachExcelNextCyclePublishResult; athlete: string; program: Program
  predecessor?: string | null; restartOnly?: boolean
  sourceHash: string; contentHash: string; lastError: CoachExcelNextCycleLastError | null; activatedAt: string | null
}
export type Athlete = {
  id: string; membership: string; pairingEpoch: string; removedAt: string | null; erased: boolean
  pairedAt: string | null; revokedAt: string | null; invite: { url: string; createdAt: string; expiresAt: string } | null
  profile: AthleteProfileV1; notes: CoachAthleteNotesV1; maxes: ProgrammingMaxRecordV1[]
  trackingVersion: number; coachRequired: string[]; athleteAdded: string[]
  drafts: Record<string, CoachCycleDraftRecord>; deletedDrafts: string[]
  running: Program | null; queued: string | null; history: Program[]; resetVersion: number
  resetEvents: Array<{ id: string; assignment: string; program: string; title: string; at: string }>
}
export type State = {
  fixtureVersion: 3
  libraryTemplates: Record<string, CoachLibraryTemplateRecord | null>
  settings: WorkspaceSettingsV1; athletes: Record<string, Athlete>; publications: Record<string, Publication>
  maxReports: CoachMaxReportV1[]; trackingRequests: CoachPersonalTrackingRequestV2[]
  catalog: TrackedExerciseV1[]; competition: Record<SystemTrackedExerciseV1['lift'], string>
  generation: number; receipts: Record<string, { signature: string; value: unknown }>
}
