import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isAuthApiError, isAuthRefreshDiscardedError, isAuthRetryableFetchError, isAuthSessionMissingError, type Session } from '@supabase/supabase-js'
import { appMode, authStorageAvailable, supabase } from './config'

type AuthStatus = 'demo' | 'loading' | 'signed-out' | 'signed-in' | 'recovering' | 'unavailable'

const sessionExpiredMessage = 'Your session has expired. Please sign in again.'
const sessionUnavailableMessage = 'We could not verify your session. Check the connection and try again.'
const storageUnavailableMessage = 'Persistent browser storage is unavailable. Enable site storage or use a normal browser window, then reload.'
const terminalRefreshFailure = (error: unknown) => isAuthSessionMissingError(error)
  || (isAuthApiError(error) && ['refresh_token_not_found', 'refresh_token_already_used', 'session_expired', 'session_not_found', 'user_banned', 'user_not_found'].includes(error.code ?? ''))
const storageFailure = (error: unknown) => error instanceof DOMException
  && ['SecurityError', 'QuotaExceededError', 'InvalidStateError', 'NotSupportedError'].includes(error.name)

type AuthState = {
  status: AuthStatus
  session: Session | null
  notice: string | null
  error: string | null
  signOutPending: boolean
  getAccessToken(): Promise<string | null>
  recoverSession(failedAccessToken: string | null): Promise<boolean>
  retryRecovery(): Promise<boolean>
  sendMagicLink(email: string): Promise<void>
  signInWithPassword(email: string, password: string): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export type AuthDestination = 'demo' | 'loading' | 'signin' | 'workspace'

export function authDestination(mode: typeof appMode, loading: boolean, hasSession: boolean): AuthDestination {
  if (mode === 'demo') return 'demo'
  if (loading) return 'loading'
  return hasSession ? 'workspace' : 'signin'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialStatus: AuthStatus = appMode === 'demo' ? 'demo' : authStorageAvailable ? 'loading' : 'unavailable'
  const [status, setStatus] = useState<AuthStatus>(initialStatus)
  const [session, setSession] = useState<Session | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(authStorageAvailable ? null : storageUnavailableMessage)
  const [signOutPending, setSignOutPending] = useState(false)
  const mounted = useRef(false)
  const authorityGeneration = useRef(0)
  const sessionRef = useRef<Session | null>(null)
  const recovery = useRef<Promise<boolean> | null>(null)
  const failedAccessToken = useRef<string | null>(null)
  const lastRecoveredAccessToken = useRef<string | null>(null)
  const signOutRequested = useRef(false)
  const signOutAttempt = useRef<Promise<void> | null>(null)
  const storageUnavailable = useRef(!authStorageAvailable)

  const applyAuthority = useCallback((nextSession: Session | null, nextStatus: AuthStatus, nextError: string | null = null) => {
    if (storageUnavailable.current && nextStatus !== 'unavailable') return
    if (nextStatus === 'unavailable') storageUnavailable.current = true
    sessionRef.current = nextSession
    if (!mounted.current) return
    setSession(nextSession)
    setStatus(nextStatus)
    setError(nextError)
  }, [])

  useEffect(() => {
    if (!supabase) return
    mounted.current = true
    let active = true
    const restoreGeneration = authorityGeneration.current
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || authorityGeneration.current !== restoreGeneration) return
      if (sessionError && isAuthRetryableFetchError(sessionError)) {
        applyAuthority(null, 'recovering', sessionUnavailableMessage)
        return
      }
      applyAuthority(data.session, data.session ? 'signed-in' : 'signed-out', sessionError ? sessionExpiredMessage : null)
    }).catch((cause: unknown) => {
      if (active && authorityGeneration.current === restoreGeneration) applyAuthority(null, storageFailure(cause) ? 'unavailable' : 'recovering', storageFailure(cause) ? storageUnavailableMessage : sessionUnavailableMessage)
    })
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      if (event === 'INITIAL_SESSION' && !nextSession) return
      if (signOutRequested.current && nextSession) return
      if (event === 'SIGNED_OUT') {
        signOutRequested.current = false
        setSignOutPending(false)
      }
      authorityGeneration.current += 1
      applyAuthority(nextSession, nextSession ? 'signed-in' : 'signed-out')
    })
    return () => {
      active = false
      mounted.current = false
      authorityGeneration.current += 1
      subscription.subscription.unsubscribe()
    }
  }, [applyAuthority])

  const getAccessToken = useCallback(async () => {
    if (!supabase) return null
    const readGeneration = authorityGeneration.current
    try {
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (!mounted.current || storageUnavailable.current || signOutRequested.current) return null
      if (authorityGeneration.current !== readGeneration) return sessionRef.current?.access_token ?? null
      if (sessionError) return null
      if (data.session?.access_token !== sessionRef.current?.access_token) {
        authorityGeneration.current += 1
        applyAuthority(data.session, data.session ? 'signed-in' : 'signed-out')
      }
      return data.session?.access_token ?? null
    } catch (cause) {
      if (storageFailure(cause)) applyAuthority(null, 'unavailable', storageUnavailableMessage)
      return null
    }
  }, [applyAuthority])

  const recoverSession = useCallback(async (failedToken: string | null): Promise<boolean> => {
    if (!supabase || !mounted.current || storageUnavailable.current) return false
    if (recovery.current) return recovery.current
    failedAccessToken.current = failedToken
    if (failedToken && sessionRef.current?.access_token !== failedToken) return true

    if (failedToken && lastRecoveredAccessToken.current === failedToken) {
      applyAuthority(sessionRef.current, 'recovering', 'The refreshed session was rejected. Check the connection and retry the session check.')
      return false
    }

    applyAuthority(sessionRef.current, 'recovering')
    const attempt = (async () => {
      const readGeneration = authorityGeneration.current
      try {
        const current = await supabase.auth.getSession()
        if (!mounted.current) return false
        if (authorityGeneration.current !== readGeneration) return Boolean(sessionRef.current)
        if (current.error) {
          if (isAuthRetryableFetchError(current.error)) {
            applyAuthority(sessionRef.current, 'recovering', sessionUnavailableMessage)
            return false
          }
          if (!terminalRefreshFailure(current.error)) {
            applyAuthority(sessionRef.current, 'recovering', sessionUnavailableMessage)
            return false
          }
          applyAuthority(null, 'signed-out', sessionExpiredMessage)
          return false
        }
        if (!current.data.session) {
          applyAuthority(null, 'signed-out')
          return false
        }
        if (!failedToken || current.data.session.access_token !== failedToken) {
          applyAuthority(current.data.session, 'signed-in')
          return true
        }

        const refreshGeneration = authorityGeneration.current
        const refreshed = await supabase.auth.refreshSession()
        if (!mounted.current) return false
        if (authorityGeneration.current !== refreshGeneration) {
          if (!sessionRef.current) return false
          lastRecoveredAccessToken.current = sessionRef.current.access_token
          applyAuthority(sessionRef.current, 'signed-in')
          return true
        }
        if (refreshed.data.session && !refreshed.error) {
          lastRecoveredAccessToken.current = refreshed.data.session.access_token
          applyAuthority(refreshed.data.session, 'signed-in')
          return true
        }
        if (refreshed.error && isAuthRefreshDiscardedError(refreshed.error)) {
          const latest = await supabase.auth.getSession()
          if (latest.data.session && !latest.error && latest.data.session.access_token !== failedToken) {
            lastRecoveredAccessToken.current = latest.data.session.access_token
            applyAuthority(latest.data.session, 'signed-in')
            return true
          }
        }
        if (!refreshed.error || !terminalRefreshFailure(refreshed.error)) {
          applyAuthority(sessionRef.current, 'recovering', 'Your session could not be refreshed while the service is unavailable. Check the connection and try again.')
          return false
        }
        await supabase.auth.signOut({ scope: 'local' })
        applyAuthority(null, 'signed-out', sessionExpiredMessage)
        return false
      } catch (cause) {
        if (mounted.current) {
          applyAuthority(null, storageFailure(cause) ? 'unavailable' : 'recovering', storageFailure(cause) ? storageUnavailableMessage : sessionUnavailableMessage)
        }
        return false
      }
    })()
    recovery.current = attempt
    try {
      return await attempt
    } finally {
      if (recovery.current === attempt) recovery.current = null
    }
  }, [applyAuthority])

  const retryRecovery = useCallback(() => {
    lastRecoveredAccessToken.current = null
    return recoverSession(failedAccessToken.current)
  }, [recoverSession])

  const sendMagicLink = useCallback(async (email: string) => {
    if (!supabase || storageUnavailable.current) throw new Error('Connected auth is unavailable.')
    signOutRequested.current = false
    setError(null)
    setNotice(null)
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
      })
      if (!otpError) {
        setNotice('Check your inbox for your sign-in link. Open it to continue setting up or return to your workspace.')
        return
      }
      setError('We could not send the sign-in link. Check the address and try again.')
    } catch (cause) {
      if (storageFailure(cause)) applyAuthority(null, 'unavailable', storageUnavailableMessage)
      else setError('We could not send the sign-in link. Check the address and try again.')
    }
  }, [applyAuthority])

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!supabase || storageUnavailable.current) throw new Error('Connected auth is unavailable.')
    signOutRequested.current = false
    setError(null)
    setNotice(null)
    try {
      const { error: passwordError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (!passwordError) {
        setNotice(null)
        return
      }
      setError('We could not sign you in with that email and password.')
    } catch (cause) {
      if (storageFailure(cause)) applyAuthority(null, 'unavailable', storageUnavailableMessage)
      else setError('We could not sign you in with that email and password.')
    }
  }, [applyAuthority])

  const signOut = useCallback((): Promise<void> => {
    if (!supabase) return Promise.resolve()
    if (signOutAttempt.current) return signOutAttempt.current
    signOutRequested.current = true
    lastRecoveredAccessToken.current = null
    setSignOutPending(true)
    applyAuthority(null, 'recovering')
    let attempt!: Promise<void>
    attempt = (async () => {
      try {
        const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
        if (!mounted.current) return
        if (!signOutRequested.current) {
          setSignOutPending(false)
          applyAuthority(null, 'signed-out')
          return
        }
        if (signOutError) {
          applyAuthority(null, 'recovering', 'Your local sign-out could not be completed. Check the connection and retry sign out.')
          return
        }
        signOutRequested.current = false
        setSignOutPending(false)
        applyAuthority(null, 'signed-out')
      } catch (cause) {
        if (!mounted.current) return
        if (!signOutRequested.current) {
          setSignOutPending(false)
          applyAuthority(null, 'signed-out')
          return
        }
        applyAuthority(null, storageFailure(cause) ? 'unavailable' : 'recovering', storageFailure(cause) ? storageUnavailableMessage : 'Your local sign-out could not be completed. Check the connection and retry sign out.')
      } finally {
        if (signOutAttempt.current === attempt) signOutAttempt.current = null
      }
    })()
    signOutAttempt.current = attempt
    return attempt
  }, [applyAuthority])

  useEffect(() => {
    const retryPendingSignOut = () => { if (signOutRequested.current) void signOut() }
    window.addEventListener('online', retryPendingSignOut)
    return () => window.removeEventListener('online', retryPendingSignOut)
  }, [signOut])

  const value = useMemo<AuthState>(() => ({
    status,
    session,
    notice,
    error,
    signOutPending,
    getAccessToken,
    recoverSession,
    retryRecovery,
    sendMagicLink,
    signInWithPassword,
    signOut,
  }), [error, getAccessToken, notice, recoverSession, retryRecovery, sendMagicLink, session, signInWithPassword, signOut, signOutPending, status])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
