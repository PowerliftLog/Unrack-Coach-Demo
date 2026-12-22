import {
  COACH_LIBRARY_TEMPLATE_PATHS,
  type CoachLibraryTemplateDeleteInput, type CoachLibraryTemplateListInput,
  type CoachLibraryTemplateReadInput, type CoachLibraryTemplateRecord, type CoachLibraryTemplateSaveInput,
} from '../../lib/coach-library-template-api'
import type { State } from './model'
import { fail, route } from './route'
import { coachAccount, hashToken, isoNow } from './seed'

function summary({ source: _source, source_hash: _hash, ...record }: CoachLibraryTemplateRecord) {
  return record
}

function liveTemplates(state: State) {
  return Object.values(state.libraryTemplates).filter(row => row !== null)
}

export const libraryTemplateRoutes = {
  [COACH_LIBRARY_TEMPLATE_PATHS.save]: route<CoachLibraryTemplateSaveInput>((state, input) => {
    const { template, gym, expected_revision, source } = input
    const previous = state.libraryTemplates[template]
    if (previous === null) fail(409, 'library_template_deleted')
    if (!previous && expected_revision !== 0) fail(404, 'not_found')
    if (previous && previous.revision !== expected_revision) fail(409, 'library_template_revision_conflict')
    if (!previous && liveTemplates(state).length >= 200) fail(409, 'library_template_limit')
    const name = input.name.replace(/^ +| +$/g, '')
    const revision = expected_revision + 1
    const updated_at = isoNow()
    const source_hash = hashToken(JSON.stringify(source))
    state.libraryTemplates[template] = {
      template_id: template, gym_id: gym, owner_coach_id: coachAccount.id, name, revision, updated_at,
      weeks: source.intake.weeks, days: source.intake.days, can_edit: true, source, source_hash,
    }
    return { template_id: template, gym_id: gym, name, revision, updated_at, source_hash, deleted: false }
  }, true),
  [COACH_LIBRARY_TEMPLATE_PATHS.list]: route<CoachLibraryTemplateListInput>((state, { page_limit = 100 }) =>
    liveTemplates(state).sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.template_id.localeCompare(b.template_id))
      .slice(0, page_limit).map(summary)),
  [COACH_LIBRARY_TEMPLATE_PATHS.read]: route<CoachLibraryTemplateReadInput>((state, { template }) =>
    state.libraryTemplates[template] ?? fail(404, 'not_found')),
  [COACH_LIBRARY_TEMPLATE_PATHS.delete]: route<CoachLibraryTemplateDeleteInput>((state, { gym, template, expected_revision }) => {
    const record = state.libraryTemplates[template]
    if (record === null) fail(409, 'library_template_deleted')
    if (!record) fail(404, 'not_found')
    if (record.revision !== expected_revision) fail(409, 'library_template_revision_conflict')
    state.libraryTemplates[template] = null
    return { template_id: template, gym_id: gym, revision: record.revision + 1, deleted: true }
  }, true),
}
