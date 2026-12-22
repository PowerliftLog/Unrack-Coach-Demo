import { coachAccount } from './seed'

const encode = (value: object) => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const expires_at = 4_102_444_800
const user = {
  id: coachAccount.subject, aud: 'authenticated', role: 'authenticated', email: coachAccount.email,
  email_confirmed_at: '2025-01-01T00:00:00Z', created_at: '2025-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [],
  is_anonymous: false,
}
export const supabaseOrigin = 'https://fake-supabase.unrack.invalid'
export const signedOutKey = 'unrack-live-review-signed-out'
// Matches the default storage key in supabase-js for this fake project URL.
const authKey = `sb-${new URL(supabaseOrigin).hostname.split('.')[0]}-auth-token`

export function seedSupabaseSession(storage: Pick<Storage, 'getItem' | 'setItem'>, browserSession: Pick<Storage, 'getItem'>) {
  if (storage.getItem(authKey) === null && browserSession.getItem(signedOutKey) === null) {
    storage.setItem(authKey, JSON.stringify(session()))
  }
}

function session() {
  const access_token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    sub: user.id, email: user.email, exp: expires_at, role: user.role, aud: user.aud, jti: crypto.randomUUID(),
  })}.local`
  return { access_token, refresh_token: 'fictional-local-review-refresh', expires_at,
    expires_in: expires_at - Math.floor(Date.now() / 1000), token_type: 'bearer', user }
}
const authError = (status: number, error_code: string, msg: string) => Response.json({ code: status, error_code, msg }, { status })

export function handleSupabase(url: URL, method: string, body: Record<string, unknown>, headers: Headers, onSignOut?: () => void) {
  const path = url.pathname
  if (method === 'POST' && path === '/auth/v1/token') {
    const grant = url.searchParams.get('grant_type')
    if (grant === 'password') {
      return body.email === coachAccount.email && body.password === coachAccount.password
        ? Response.json(session()) : authError(400, 'invalid_credentials', 'Invalid login credentials')
    }
    if (grant === 'refresh_token') {
      return body.refresh_token === 'fictional-local-review-refresh'
        ? Response.json(session()) : authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
    }
  }
  if (method === 'POST' && path === '/auth/v1/otp') return Response.json({})
  if (method === 'POST' && path === '/auth/v1/logout') {
    if (url.searchParams.get('scope') !== 'others') onSignOut?.()
    return new Response(null, { status: 204 })
  }
  if (method === 'GET' && path === '/auth/v1/user') {
    return headers.get('authorization')?.endsWith('.local') ? Response.json(user)
      : authError(401, 'bad_jwt', 'Invalid JWT')
  }
  console.warn('[live-fake] unhandled Supabase route', method, path)
  return authError(501, 'local_fake_unhandled', path)
}
