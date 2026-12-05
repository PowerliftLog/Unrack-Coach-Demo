import type { RefObject } from 'react'
import type { CoachSheetActions, CoachSheetToolbarState } from './review/CoachSheetEditorProof'
import { percentConversionLabel } from './lib/coach-percent-resolution'
import './coach-builder.css'


export const BUILDER_LOAD_TOOLS_VISIBLE = false

const savedTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

export function CoachBuilderToolbar({ sheet, state, savedAt, autosaving, saveFailed, onRetrySave, published, busy, saveBlocked, templateMode = false, onLibrary, onCopy }: {
  sheet: RefObject<CoachSheetActions | null>
  state: CoachSheetToolbarState | null
  savedAt?: string
  autosaving?: boolean
  saveFailed?: boolean
  onRetrySave(): void
  published?: boolean
  busy: boolean
  saveBlocked?: boolean
  templateMode?: boolean
  onLibrary?: () => void
  onCopy?: () => void
}) {
  const working = busy || state?.saving || state?.publishing
  const copyMode = Boolean(onCopy)
  return <div className="ccb-toolbar" role="group" aria-label="Builder actions">
    <div className="ccb-tool-group">
      <button type="button" aria-expanded={Boolean(state?.settingsOpen)} disabled={!state || copyMode || working} onClick={() => sheet.current?.openSettings()}>Cycle details</button>
      {onLibrary && <button type="button" disabled={working} onClick={onLibrary}>Library</button>}
    </div>
    {Boolean(state?.days.length) && <div className="ccb-tool-group" role="group" aria-label="Go to day">
      <span>Go to</span>{state?.days.map((day, index) => <button key={day} type="button" aria-label={day} onClick={() => sheet.current?.jumpToDay(index)}>{day.slice(0, 3)}</button>)}
    </div>}
    <div className="ccb-tool-group" role="group" aria-label="Spreadsheet zoom">
      <button type="button" aria-label="Zoom out" disabled={!state || state.zoom <= 30} onClick={() => sheet.current?.zoom(-1)}>−</button>
      <span>{state ? `${state.zoom}%` : '—'}</span>
      <button type="button" aria-label="Zoom in" disabled={!state || state.zoom >= 150} onClick={() => sheet.current?.zoom(1)}>+</button>
    </div>
    {BUILDER_LOAD_TOOLS_VISIBLE && !templateMode && <div className="ccb-tool-group">
      <button type="button" aria-pressed={Boolean(state?.pastWeightsOpen && state.selectedExercise)} disabled={!state?.selectedExercise}
        title={state?.selectedExercise || 'Select an exercise'} onClick={() => sheet.current?.openPastWeights()}>Previous weights</button>
      <button type="button" disabled={copyMode || working || !state?.hasPercentCells} onClick={() => sheet.current?.openConvert()}>{percentConversionLabel(state?.unit ?? 'lb')}</button>
    </div>}
    <div className="ccb-tool-group ccb-tool-end">
      {onCopy ? <button type="button" className="ccb-primary" disabled={working} onClick={onCopy}>Use as start for next cycle</button> : <>
        <span className="ccb-save-status" role="status">{autosaving ? 'Saving…' : saveFailed ? "Couldn't save · " : savedAt ? `Saved ${savedTime.format(new Date(savedAt))}` : ''}</span>
        {saveFailed && !autosaving && <button type="button" disabled={working} onClick={onRetrySave}>Retry</button>}
        {!templateMode && <button type="button" className="ccb-primary" disabled={!state?.canPublish || working || saveBlocked || published}
          onClick={() => void sheet.current?.publish()}>{published ? 'Published ✓' : 'Publish'}</button>}
      </>}
    </div>
  </div>
}
