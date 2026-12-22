import type { CoachDashboardRosterItemV4, CoachDashboardRosterReadTokenV4, CoachDashboardAssignmentItemV2, CoachNavigationAssignmentItem } from '../../lib/coach-api'
import type { AthleteConnectionStatus } from '../../lib/pwa-pairing-api'
import { localToday } from '../../lib/local-date'
import type { Athlete, Program, State } from './model'
import { athleteFor, athleteRoute, expectVersion, fail, page, route, type ApiInput, type Route } from './route'
import { coachAccount, fixtureId, gymId, hashToken, isoNow, makeAthlete, offsetDate, uuid } from './seed'
import { cancelQueue } from './cycles'

const ordered = (one: string, two: string) => one === two ? 0 : one < two ? -1 : 1
const membership = (athlete: Athlete) => athlete.removedAt ? 'former' as const : 'active' as const
const roster = (state: State) => Object.values(state.athletes).filter(athlete => !athlete.removedAt && !athlete.erased)
  .sort((one, two) => ordered(one.profile.name, two.profile.name) || ordered(one.id, two.id))
const rosterIdentity = (athlete: Athlete) => ({ athlete_id: athlete.id, roster_name: athlete.profile.name })

const principal = (state: State) => ({ principal_id: coachAccount.subject, principal_lifecycle_key: fixtureId(5), principal_generation: String(state.generation) })
const gymToken = (state: State) => ({ ...principal(state), gym_id: gymId, gym_lifecycle_key: fixtureId(6), gym_generation: String(state.generation) })
const athleteToken = (state: State, athlete: Athlete) => ({ ...gymToken(state), athlete_id: athlete.id,
  athlete_lifecycle_key: athlete.membership, athlete_generation: String(state.generation) })
const dashboardToken = (state: State, size: number) => ({ ...gymToken(state), visibility_kind: 'gym' as const,
  materialization_generation: String(state.generation), materialization_as_of_date: localToday(), page_size: String(size) })
const dashboardPage = (token: Pick<CoachDashboardRosterReadTokenV4, 'visibility_kind' | 'materialization_as_of_date'>) => ({ visibility_kind: token.visibility_kind, server_as_of_date: token.materialization_as_of_date })
const assignment = (program: Program) => ({
  assignment_id: program.assignment, program_id: program.id, program_name: program.source.intake.name,
  program_status: 'active' as const, assigned_at: program.publishedAt, start_on: program.source.intake.start,
  end_on: offsetDate(program.source.intake.start, program.source.intake.weeks * 7 - 1),
})
const assignmentRows = (athlete: Athlete): CoachDashboardAssignmentItemV2[] =>
  [...(athlete.running ? [{ program: athlete.running, active: true }] : []), ...athlete.history.map(program => ({ program, active: false }))]
    .map(({ program, active }): CoachDashboardAssignmentItemV2 => ({
      ...assignment(program), assignment_status: active ? 'active' : 'completed', has_release: true,
      lifecycle_bucket: active ? 'current_active' : 'completed_or_revoked', archived_at: null,
      archive_generation: '0', archive_eligible: !active, archive_blocker: active ? 'current_program' : null,
    })).sort((one, two) => ordered(two.assigned_at, one.assigned_at) || ordered(two.assignment_id, one.assignment_id))

function rosterItem(athlete: Athlete): CoachDashboardRosterItemV4 {
  const active = athlete.running
  const drafts = active ? [] : Object.values(athlete.drafts)
  const draft = drafts.length === 1 ? drafts[0] : null
  const intake = draft?.source.intake
  return {
    ...rosterIdentity(athlete), roster_status: 'active', has_active_assignment: Boolean(active),
    current_assignment_id: active?.assignment ?? null, current_assignment_available: Boolean(active),
    current_assignment: active ? { ...assignment(active), lifecycle_bucket: 'current_active' } : null,
    lifecycle_counts: { current_active: Number(Boolean(active)), unreleased_draft: drafts.length, unreleased_future: 0,
      historical_released: 0, completed_or_revoked: athlete.history.length },
    future_or_draft_plan_count: drafts.length, program_readiness: active ? 'ready' : null,
    programming_state: active ? 'current' : 'needs_programming',
    resumable_plan_count: drafts.length,
    resumable_plan: draft && intake ? {
      assignment_id: draft.draft_id, program_id: draft.draft_id, program_name: intake.name, program_status: 'draft',
      lifecycle_bucket: 'unreleased_draft', assigned_at: draft.updated_at, start_on: intake.start,
      end_on: offsetDate(intake.start, intake.weeks * 7 - 1),
    } : null,
  }
}

function dashboardRoster(state: State, input: ApiInput<'getCoachDashboardRosterPageV4'>, version: 4 | 2) {
  const token: CoachDashboardRosterReadTokenV4 = {
    ...dashboardToken(state, input.page_size), page_kind: 'coach_dashboard_roster_v4',
    programming_snapshot: hashToken(String(state.generation)).slice(0, 32),
    group_kind: input.group_kind, search_text: input.search_text,
    cursor_roster_name: input.cursor?.roster_name ?? null, cursor_athlete_id: input.cursor?.athlete_id ?? null,
  }
  const tokenFor = (cursor: typeof input.cursor) => ({
    ...token, page_kind: version === 4 ? 'coach_dashboard_roster_v4' : 'coach_dashboard_roster_v2',
    cursor_roster_name: cursor?.roster_name ?? null, cursor_athlete_id: cursor?.athlete_id ?? null,
  })
  const readToken = tokenFor(input.cursor)
  if (input.expected_read_token) expectVersion(JSON.stringify(readToken), JSON.stringify(input.expected_read_token), 'dashboard_read_changed')
  const rows = roster(state).filter(athlete =>
    Boolean(athlete.running) === (input.group_kind === 'current_clients')
    && (!input.search_text || athlete.profile.name.toLocaleLowerCase('en-US').includes(input.search_text)))
  const result = page(rows, input.cursor, input.page_size, rosterIdentity)
  return { ...dashboardPage(token), ...result, contract_version: version, dashboard_read_token: readToken,
    next_read_token: result.next_cursor ? tokenFor(result.next_cursor) : null,
    items: result.items.map(athlete => {
      const { resumable_plan_count, resumable_plan, ...base } = rosterItem(athlete)
      return version === 4 ? { ...base, resumable_plan_count, resumable_plan } : base
    }),
  }
}

const status = (athlete: Athlete) => ({
  contract_version: 1, athlete_id: athlete.id, membership_state: membership(athlete),
  pairing_epoch: athlete.pairingEpoch, removed: Boolean(athlete.removedAt),
})
function revoke(athlete: Athlete, now: string) {
  athlete.invite = null
  if (!athlete.pairedAt) return
  athlete.pairedAt = null
  athlete.revokedAt = now
  athlete.pairingEpoch = uuid()
}
function connection(athlete: Athlete): AthleteConnectionStatus {
  const rows = athlete.running?.workouts ?? []
  const completed = rows.filter(row => row.performedAt !== null)
  const opened = rows.filter(row => row.performedAt !== null || row.openedAt !== null)
  const inviteActive = Boolean(athlete.invite && athlete.invite.expiresAt > isoNow())
  return {
    state: athlete.pairedAt ? opened.length ? 'opened' : rows.length ? 'waiting_for_download' : 'paired'
      : inviteActive ? 'invite_ready' : athlete.invite ? 'expired' : athlete.revokedAt ? 'revoked' : 'not_connected',
    invite_active: inviteActive, invite_created_at: athlete.invite?.createdAt ?? null, invite_expires_at: athlete.invite?.expiresAt ?? null,
    paired_at: athlete.pairedAt, device_last_seen_at: athlete.pairedAt ? completed.at(-1)?.performedAt ?? athlete.pairedAt : null,
    device_revoked_at: athlete.revokedAt, expected_receipts: athlete.pairedAt ? rows.length : 0,
    acknowledged_receipts: athlete.pairedAt ? opened.length : 0, opened_receipts: athlete.pairedAt ? opened.length : 0,
    last_downloaded_at: athlete.pairedAt ? completed.at(-1)?.performedAt ?? null : null,
    last_opened_at: athlete.pairedAt ? completed.at(-1)?.performedAt ?? null : null,
  }
}

export const rosterRoutes: Record<string, Route> = {
  '/api/coach-setup-status-v1': route(state => ({ contract_version: 1, state: 'workspace', coach_display_name: state.settings.coach.display_name })),
  '/api/coach-workspace-settings-v1': route(state => state.settings),
  '/api/save-coach-name-v1': route<ApiInput<'saveCoachNameV1'>>((state, input) => {
    expectVersion(state.settings.coach.name_version, input.expected_name_version, 'settings_changed')
    state.settings.coach.display_name = input.display_name.trim()
    state.settings.coach.name_version++
    return state.settings
  }, true),
  '/api/save-workspace-name-v1': route<ApiInput<'saveWorkspaceNameV1'>>((state, input) => {
    expectVersion(state.settings.workspace.name_version, input.expected_name_version, 'settings_changed')
    state.settings.workspace.name = input.workspace_name.trim()
    state.settings.workspace.name_version++
    state.generation++
    return state.settings
  }, true),
  '/api/coach-navigation-gyms-v4': route<ApiInput<'getCoachNavigationGymsV4'>>((state, input) => {
    const token = { ...principal(state), page_kind: 'gyms' }
    if (input.expected_read_token) expectVersion(JSON.stringify(token), JSON.stringify(input.expected_read_token), 'navigation_read_changed')
    return { navigation_read_token: token, items: [{ gym_id: gymId, gym_name: state.settings.workspace.name, role: 'owner' }],
      next_cursor: null, has_more: false }
  }),
  '/api/coach-navigation-roster-v4': route<ApiInput<'getCoachNavigationRosterV4'>>((state, input) => {
    const token = { ...gymToken(state), page_kind: 'roster' }
    if (input.expected_read_token) expectVersion(JSON.stringify(token), JSON.stringify(input.expected_read_token), 'navigation_read_changed')
    return { navigation_read_token: token, ...page(roster(state).map(athlete => ({
      ...rosterIdentity(athlete), gym_id: gymId, roster_status: membership(athlete), active_device_count: Number(Boolean(athlete.pairedAt)),
    })), input.cursor, input.page_size, row => ({ ...token, roster_name: row.roster_name, athlete_id: row.athlete_id })) }
  }),
  '/api/coach-navigation-assignments-v4': athleteRoute<ApiInput<'getCoachNavigationAssignmentsV4'>>((athlete, input, state) => {
    const token = { ...athleteToken(state, athlete), page_kind: 'assignments' }
    if (input.expected_read_token) expectVersion(JSON.stringify(token), JSON.stringify(input.expected_read_token), 'navigation_read_changed')
    const programs = [athlete.running, ...athlete.history].filter((program): program is Program => Boolean(program))
      .sort((one, two) => ordered(two.publishedAt, one.publishedAt) || ordered(two.assignment, one.assignment))
    const result = page(programs, input.cursor, input.page_size, program => ({ ...token, assigned_at: program.publishedAt, assignment_id: program.assignment }))
    return { navigation_read_token: token, ...result, items: result.items.map((program): CoachNavigationAssignmentItem => {
      const expected = program.workouts.length
      const acknowledged = program.workouts.filter(row => row.performedAt || row.openedAt).length
      return { gym_id: gymId, athlete_id: athlete.id, program_id: program.id, program_name: program.source.intake.name,
        assignment_id: program.assignment, program_status: 'active', assignment_status: program === athlete.running ? 'active' : 'completed',
        builder_version: program.revision, delivery: {
          status: athlete.pairedAt ? acknowledged === expected ? 'downloaded' : acknowledged ? 'partially_downloaded' : 'awaiting_download' : 'awaiting_device',
          released_at: program.publishedAt, expected_receipts: expected, issued_receipts: athlete.pairedAt ? expected : 0,
          acknowledged_receipts: athlete.pairedAt ? acknowledged : 0,
        } }
    }) }
  }),
  '/api/coach-dashboard-roster-page-v4': route<ApiInput<'getCoachDashboardRosterPageV4'>>((state, input) => dashboardRoster(state, input, 4)),
  '/api/coach-dashboard-roster-page-v3': route<ApiInput<'getCoachDashboardRosterPageV4'>>((state, input) => dashboardRoster(state, input, 2)),
  '/api/coach-dashboard-assignments-page-v2': athleteRoute<ApiInput<'getCoachDashboardAssignmentsPageV2'>>((athlete, input, state) => {
    const tokenFor = (cursor: typeof input.cursor) => ({
      ...athleteToken(state, athlete), ...dashboardToken(state, input.page_size), page_kind: 'coach_dashboard_assignments_v2',
      lifecycle_filter: input.lifecycle_filter, archive_visibility: input.archive_visibility,
      cursor_assigned_at: cursor?.assigned_at ?? null, cursor_assignment_id: cursor?.assignment_id ?? null,
    })
    const token = tokenFor(input.cursor)
    if (input.expected_read_token) expectVersion(JSON.stringify(token), JSON.stringify(input.expected_read_token), 'dashboard_read_changed')
    const rows = input.archive_visibility === 'archived' ? [] : assignmentRows(athlete)
      .filter(row => input.lifecycle_filter === 'all' || input.lifecycle_filter === row.lifecycle_bucket)
    const result = page(rows, input.cursor, input.page_size, row => ({ assigned_at: row.assigned_at, assignment_id: row.assignment_id }))
    return { ...dashboardPage(token), ...result, contract_version: 2, dashboard_read_token: token,
      next_read_token: result.next_cursor ? tokenFor(result.next_cursor) : null }
  }),
  '/api/add-roster-athlete': route<ApiInput<'addRosterAthlete'>>((state, input) => {
    const name = input.new_roster_name.trim()
    if (!name || name.length > 120) fail(400, 'invalid_request_body')
    if (input.existing_athlete) fail(403, 'access_denied')
    const athlete = makeAthlete(uuid(), name)
    state.athletes[athlete.id] = athlete
    state.generation++
    return athlete.id
  }, true),
  '/api/coach-client-removal-context-v1': athleteRoute(status, false, true),
  '/api/coach-removed-clients-v1': route<ApiInput<'getCoachRemovedClientsV1'>>((state, input) => {
    const candidates = Object.values(state.athletes).filter(athlete => athlete.removedAt && !athlete.erased)
      .sort((one, two) => ordered(one.id, two.id))
    const { items, next_cursor } = page(candidates, input.cursor, input.page_size, athlete => athlete.id)
    return { contract_version: 1, items: items.map(athlete => ({
      athlete_id: athlete.id, name: athlete.profile.name, membership_state: 'former',
      pairing_epoch: athlete.pairingEpoch, removed_at: athlete.removedAt,
    })), next_cursor }
  }),
  '/api/set-coach-client-removed-v1': athleteRoute<ApiInput<'setCoachClientRemovedV1'>>((athlete, input, state) => {
    expectVersion(membership(athlete), input.expected_membership_state, 'client_membership_changed')
    expectVersion(athlete.pairingEpoch, input.expected_pairing_epoch, 'client_membership_changed')
    const now = isoNow()
    athlete.removedAt = input.removed ? now : null
    if (input.removed) {
      revoke(athlete, now)
      cancelQueue(state, athlete, 'membership_revoked')
    }
    state.generation++
    return status(athlete)
  }, true, true),
  '/api/coach-erase-athlete-v1': athleteRoute<ApiInput<'eraseCoachAthleteV1'>>((athlete, input, state) => {
    if (athlete.profile.name !== input.confirm_name) fail(422, 'erase_confirm_required')
    const tombstone = uuid()
    athlete.drafts = Object.fromEntries(Object.values(athlete.drafts).map(record => [record.draft_id, { ...record,
      source: { ...record.source, intake: { ...record.source.intake, client: tombstone } } }]))
    athlete.erased = true
    cancelQueue(state, athlete, 'athlete_erasure')
    revoke(athlete, isoNow())
    athlete.running = null
    athlete.history = []
    athlete.resetEvents = []
    athlete.profile = makeAthlete(athlete.id, 'Deleted athlete').profile
    athlete.notes = { ...athlete.notes, text: '' }
    athlete.maxes = []
    state.maxReports = state.maxReports.filter(report => report.athlete_id !== athlete.id)
    state.trackingRequests = state.trackingRequests.filter(request => request.athlete_id !== athlete.id)
    state.generation++
    return { state: 'erased', replayed: false }
  }, true, true),
  '/api/coach-erased-athlete-drafts-v2': route<ApiInput<'getCoachErasedAthleteDraftsV2'>>((state, input) => {
    const records = Object.values(state.athletes).filter(athlete => athlete.erased).flatMap(athlete => Object.values(athlete.drafts))
      .sort((one, two) => ordered(two.updated_at, one.updated_at) || ordered(two.draft_id, one.draft_id))
    const { items, next_cursor } = page(records, input.cursor_updated_at && input.cursor_draft ? { updated_at: input.cursor_updated_at, draft_id: input.cursor_draft } : null, input.page_limit, draft => ({ updated_at: draft.updated_at, draft_id: draft.draft_id }))
    return { contract_version: 1, items: items.map(({ draft_id, updated_at, source }) => {
      const { name, weeks, days, unit } = source.intake
      return { draft_id, updated_at, name, weeks, days, unit }
    }), next_cursor }
  }),
  '/api/coach-erased-athlete-draft-read-v1': route<ApiInput<'readCoachErasedAthleteDraftV1'>>((state, input) => {
    const match = Object.values(state.athletes).find(athlete => athlete.erased && Object.hasOwn(athlete.drafts, input.draft))
    if (!match) fail(403, 'access_denied')
    const { draft_id, updated_at, revision, source } = match.drafts[input.draft]
    return { contract_version: 1, draft_id, updated_at, revision, source }
  }),
  '/api/athlete-invites/v1/status': athleteRoute(connection),
  '/api/athlete-invites/v1/issue': athleteRoute<{ replacement: boolean }>((athlete, input) => {
    if (athlete.pairedAt && !input.replacement) fail(409, 'replacement_required')
    athlete.invite = { url: `https://fake-athlete.unrack.invalid/pair/#${uuid()}`, createdAt: isoNow(),
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() }
    return { invite_url: athlete.invite.url, expires_at: athlete.invite.expiresAt, state: 'invite_ready' }
  }, true),
  '/api/athlete-invites/v1/revoke': athleteRoute(athlete => {
    athlete.invite = null
    return { state: 'not_connected', revoked_at: isoNow() }
  }, true),
  '/api/athlete-device/v1/revoke': athleteRoute((athlete, _input, state) => {
    revoke(athlete, isoNow())
    cancelQueue(state, athlete, 'athlete_disconnected')
    state.generation++
    return { state: 'revoked', revoked_at: athlete.revokedAt }
  }, true),
  '/api/coach-program-publication-metadata-v1': athleteRoute<ApiInput<'getCoachProgramPublicationMetadataV1'>>((athlete, input) => ({
    contract_version: 1, items: input.program_ids.map(program_id => {
      const program = [athlete.running, ...athlete.history].find(row => row?.id === program_id)
      if (!program) fail(403, 'access_denied')
      return { program_id, created_at: program.publishedAt, first_published_at: program.publishedAt, latest_published_at: program.publishedAt,
        releases: [{ release_id: program.release, published_at: program.publishedAt, scope_kind: 'program', week_ordinals: [], day_ordinals: [] }] }
    }),
  })),
  '/api/complete-coach-assignment-cycle-v1': athleteRoute<ApiInput<'completeCoachAssignmentCycleV1'>>((athlete, input, state) => {
    const program = athlete.running
    if (!program || program.assignment !== input.assignment_id) fail(409, 'cycle_not_active')
    if (program.workouts.some(row => row.state === 'not_started' || row.state === 'in_progress')) fail(409, 'cycle_workouts_incomplete')
    if (athlete.queued && state.publications[athlete.queued].restartOnly) fail(409, 'cycle_workouts_incomplete')
    athlete.history.push(program)
    athlete.running = null
    if (athlete.queued) {
      const next = state.publications[athlete.queued]
      next.activatedAt = isoNow()
      next.result = { ...next.result, status: 'activated', remaining: 0, closed_predecessor: true }
      athlete.running = next.program
      athlete.queued = null
    }
    state.generation++
    return { contract_version: 1, assignment_id: program.assignment, assignment_status: 'completed', completed_at: isoNow() }
  }, true),
  '/api/coach-personal-tracking-requests-v2': route<ApiInput<'getCoachPersonalTrackingRequestsV2'>>((state, input) => {
    const rows = state.trackingRequests.filter(row => row.status === 'pending' && (!input.athlete || row.athlete_id === input.athlete))
    const { items, next_cursor } = page(rows, input.cursor, input.page_size, row => row.request_id)
    return { contract_version: 2, items, next_cursor }
  }),
  '/api/review-coach-personal-tracking-request-v2': route<ApiInput<'reviewCoachPersonalTrackingRequestV2'>>((state, input) => {
    const row = state.trackingRequests.find(request => request.request_id === input.mapping_request_id)
    if (!row || row.status !== 'pending') fail(409, 'personal_row_changed')
    const athlete = athleteFor(state, row.athlete_id)
    expectVersion(row.review_version, input.expected_review_version, 'personal_review_changed')
    expectVersion(athlete.trackingVersion, input.expected_tracking_version, 'personal_snapshot_changed')
    row.status = input.action === 'resolve' ? 'resolved' : 'dismissed'
    row.exercise_id = input.exercise_id
    row.review_version++
    if (row.exercise_id) {
      athlete.athleteAdded = [...new Set([...athlete.athleteAdded, row.exercise_id])]
      athlete.trackingVersion++
    }
    return { contract_version: 2, request_id: row.request_id, status: row.status, exercise_id: row.exercise_id,
      review_version: row.review_version, tracking_version: athlete.trackingVersion }
  }, true),
}
