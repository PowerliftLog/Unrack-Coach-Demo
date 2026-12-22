import { StrictMode, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import Root from '../Root'
import { useConfirm } from '../ConfirmDialog'
import { AuthProvider, useAuth } from '../lib/auth'
import { initializeTheme } from '../lib/theme'
import type { DemoRuntime } from './demo-entry'
import '../styles.css'
import './public-demo.css'

export function mountDemo(runtime: DemoRuntime) {
  initializeTheme()
  createRoot(document.getElementById('root')!).render(
    <StrictMode><AuthProvider><PublicDemo runtime={runtime} /></AuthProvider></StrictMode>,
  )
}

function PublicDemo({ runtime }: { runtime: DemoRuntime }) {
  const { confirm, confirmDialog } = useConfirm()
  const auth = useAuth()
  const persistent = useSyncExternalStore(runtime.subscribe, runtime.persistent)
  const [error, setError] = useState<string | null>(null)
  const banner = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = banner.current!
    const layout = element.parentElement!
    const measure = () => layout.style.setProperty('--demo-banner-height', `${element.offsetHeight}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  async function reset() {
    if (!(await confirm({
      title: 'Reset the demo?',
      body: 'This resets the made-up athletes and discards your demo edits.',
      confirmLabel: 'Reset demo',
      cancelLabel: 'Keep my edits',
      destructive: true,
    }))) return
    try { runtime.reset() } catch { setError('The demo could not be reset. Check your browser storage and try again.') }
  }

  function reopen() {
    try { runtime.reopen() } catch { setError('The demo could not reopen. Enable site storage and try again.') }
  }

  return <div className="public-demo">
    {confirmDialog}
    <aside className="public-demo-banner" ref={banner} aria-label="Interactive demo information">
      <strong>UNRACK Coach · Interactive demo</strong>
      <span>{persistent ? 'Made-up athletes. Changes stay in this browser.' : 'Browser storage is unavailable. Changes last for this visit only.'}</span>
      <div className="public-demo-actions">
        <a href="https://github.com/PowerliftLog/Unrack-Coach-Demo" target="_blank" rel="noreferrer">View project</a>
        <button className="button outline" type="button" onClick={reset}>Reset demo</button>
      </div>
    </aside>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {auth.status === 'unavailable'
      ? <p className="public-demo-message" role="alert">The demo needs browser storage to open. Enable site storage and reload.</p>
      : auth.status === 'signed-out'
        ? <main className="public-demo-message">
          <h1>You signed out of the demo</h1>
          <button className="button primary" type="button" onClick={reopen}>Open the demo again</button>
        </main>
        : <Root />}
  </div>
}
