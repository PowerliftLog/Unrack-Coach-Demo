import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ModalDialog } from './ModalDialog'

export type ConfirmOptions = {
  title: string
  body?: ReactNode
  confirmLabel: string
  cancelLabel: string
  destructive?: boolean
}

export function useConfirm(): { confirm(options: ConfirmOptions): Promise<boolean>; confirmDialog: ReactNode } {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const resolve = useRef<((confirmed: boolean) => void) | null>(null)
  const titleId = useId()
  const bodyId = useId()

  useLayoutEffect(() => () => {
    resolve.current?.(false)
    resolve.current = null
  }, [])

  function confirm(details: ConfirmOptions): Promise<boolean> {
    if (resolve.current) return Promise.resolve(false)
    return new Promise(answer => {
      resolve.current = answer
      setOptions(details)
    })
  }

  function answer(confirmed: boolean) {
    const finish = resolve.current
    resolve.current = null
    setOptions(null)
    finish?.(confirmed)
  }

  const cancel = () => answer(false)
  const hasBody = options?.body != null
  const confirmDialog = options && <ModalDialog key={options.title} box className="dialog coach-confirm" labelledBy={titleId}
    describedBy={hasBody ? bodyId : undefined} initialFocus="[data-confirm-cancel]"
    onEscape={cancel} onBackdropClick={cancel}>
    <h2 id={titleId}>{options.title}</h2>
    {hasBody && <p id={bodyId}>{options.body}</p>}
    <div className="dialog-actions">
      <button type="button" className="button outline" data-confirm-cancel onClick={cancel}>{options.cancelLabel}</button>
      <button type="button" className={options.destructive ? 'button primary danger' : 'button primary'} onClick={() => answer(true)}>{options.confirmLabel}</button>
    </div>
  </ModalDialog>

  return { confirm, confirmDialog }
}
