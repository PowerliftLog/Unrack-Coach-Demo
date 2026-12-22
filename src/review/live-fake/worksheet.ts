import type { Sheet } from '@fortune-sheet/core'
import type { CoachCycleDraftSource } from '../../lib/coach-cycle-draft-api'
import { compileCoachCycleDestinationV2 } from '../../lib/coach-cycle-destination'
import type { CoachCyclePreviewV2Item, CoachCyclePreviewV2Source } from '../../lib/coach-cycle-preview-v2-api'
import { isCoachCycleSqlGroup, type CoachCycleSqlGroup } from '../../lib/coach-cycle-publish-api'
import { interpretCoachSheetDraft } from '../../lib/coach-sheet-interpret-generated'
import { isCoachExcelNextCycleCell } from '../../lib/coach-excel-next-cycle-api'

function cellReference(address: string): CoachCyclePreviewV2Source {
  const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(address)!
  const column = [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1
  return { sheet: 'cycle', address, row: Number(row) - 1, column }
}

export function worksheetIssueCell(source: CoachCycleDraftSource) {
  const { issues } = interpretCoachSheetDraft({ ...source, sheets: source.sheets as Sheet[] })
  const issue = issues.find(issue => issue.source?.sheetId === 'cycle' && issue.source.address)
  if (!issue?.source) return
  const { sheet, row, column } = cellReference(issue.source.address)
  const cell = { sheet, row, column }
  if (isCoachExcelNextCycleCell(cell)) return cell
}

export function compileWorksheet(source: CoachCycleDraftSource) {
  const interpretation = interpretCoachSheetDraft({ ...source, sheets: source.sheets as Sheet[] })
  const result = compileCoachCycleDestinationV2(interpretation, source.intake)
  if (!result.cycle) return null
  const cycle = result.cycle
  const schedule = []
  const items: CoachCyclePreviewV2Item[] = []
  for (const week of cycle.weeks) for (const day of week.days) {
    const slot = {
      week: week.ordinal, weekday: day.weekday, day: day.payload.label!,
      scheduled_date: day.plannedDate, marked_rest: day.payload.marked_rest,
    }
    schedule.push(slot)
    for (const entry of day.exerciseSources) {
      const name = cellReference(entry.nameSource.address)
      const prescription = cellReference(entry.prescriptionSource.address)
      const instruction = cellReference(entry.instructionSource.address)
      const exercise = entry.ordinal === null ? null : day.payload.ungrouped_exercises[entry.ordinal - 1]
      if (exercise?.mode === 'preserve') return null
      const groups: unknown[] = exercise?.set_groups ?? []
      const set_groups = groups.filter((group, index): group is CoachCycleSqlGroup => isCoachCycleSqlGroup(group, index + 1))
      if (set_groups.length !== groups.length) return null
      const { marked_rest: _rest, ...identity } = slot
      items.push({
        ...identity, item_index: items.length, block_id: entry.sourceExerciseId,
        status: entry.ordinal === null ? 'skipped' : 'programmed',
        name: exercise?.name ?? interpretation.coverage.find(row => row.source.address === name.address)?.text ?? '',
        prescription: entry.rawPrescription, instruction: entry.rawInstructions, set_groups,
        source: { name, prescription, instruction },
        group_source: entry.setGroups.map(group => ({ ordinal: group.position, start: group.start, end: group.end, raw: group.raw, source: prescription })),
      })
    }
  }
  const { omittedExercises, ...totals } = cycle.totals
  return { schedule, items, totals: { ...totals, skipped: omittedExercises } }
}
