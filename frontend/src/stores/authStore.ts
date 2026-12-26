import { create } from 'zustand'
import { fetchCurrentUser, login as loginApi, signup as signupApi } from '../api/auth'
import { configureApiAuth, normalizeApiError } from '../api/client'
import type { AuthStatus, LoginPayload, SignupPayload, User } from '../types/auth'

/**
 * Token storage strategy & XSS trade-off:
 *
 * 1. Primary runtime storage is in-memory Zustand state (`token`).
 * 2. To preserve an active session across page refreshes in the same browser tab,
 *    the JWT is mirrored into `sessionStorage` (NOT `localStorage`).
 * 3. Trade-off: Any JavaScript running on the same origin (for example via an XSS
 *    vulnerability) can still read `sessionStorage` and exfiltrate the bearer token.
 *    `sessionStorage` narrows exposure to a single tab lifetime compared with
 *    `localStorage`, avoids cross-tab persistence, and pairs with strict React
 *    escaping and zero third-party script injection. When the backend later adopts
 *    HttpOnly + Secure + SameSite cookies, browser-managed sessions would further
 *    reduce token exposure to XSS.
 * 4. Tokens and passwords are never logged to the console or persisted to URLs.
 */
const SESSION_TOKEN_KEY = 'krikbuzz_auth_token'

function readStoredToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_TOKEN_KEY)
    return raw && raw.trim().length > 0 ? raw : null
  } catch {
    return null
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY)
    }
  } catch {
    // Gracefully fall back to pure in-memory session if sessionStorage is unavailable.
  }
}

interface AuthState {
  token: string | null
  user: User | null
  status: AuthStatus
  isSubmitting: boolean
  error: string | null
  sessionNotice: string | null
  restoreSession: () => Promise<void>
  login: (payload: LoginPayload) => Promise<boolean>
  signup: (payload: SignupPayload) => Promise<boolean>
  logout: (notice?: string) => void
  clearError: () => void
  clearSessionNotice: () => void
}

let hasInitializedRestore = false

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  status: 'idle',
  isSubmitting: false,
  error: null,
  sessionNotice: null,

  restoreSession: async () => {
    if (hasInitializedRestore && get().status !== 'idle') {
      return
    }
    hasInitializedRestore = true

    const stored = readStoredToken()
    if (!stored) {
      set({ status: 'unauthenticated', token: null, user: null })
      return
    }

    set({ token: stored, status: 'restoring', error: null })
    try {
      const user = await fetchCurrentUser()
      // Only commit if token wasn't cleared while request was in flight.
      if (get().token === stored) {
        set({ user, status: 'authenticated' })
      }
    } catch (err) {
      const normalized = normalizeApiError(err)
      if (normalized.status === 401 || normalized.status === 403) {
        writeStoredToken(null)
        set({
          token: null,
          user: null,
          status: 'unauthenticated',
          sessionNotice: 'Your previous session expired. Please sign in again.',
        })
      } else {
        // Keep session token cleared if backend is unreachable so UI does not falsely show authenticated.
        writeStoredToken(null)
        set({
          token: null,
          user: null,
          status: 'unauthenticated',
        })
      }
    }
  },

  login: async (payload) => {
    set({ isSubmitting: true, error: null, sessionNotice: null })
    try {
      const response = await loginApi(payload)
      writeStoredToken(response.token)
      set({
        token: response.token,
        user: response.user,
        status: 'authenticated',
        isSubmitting: false,
        error: null,
      })
      return true
    } catch (err) {
      const normalized = normalizeApiError(err, 'Unable to sign in. Please try again.')
      set({
        isSubmitting: false,
        error: normalized.status === 401 ? 'Invalid email or password.' : normalized.message,
      })
      return false
    }
  },

  signup: async (payload) => {
    set({ isSubmitting: true, error: null, sessionNotice: null })
    try {
      const response = await signupApi(payload)
      writeStoredToken(response.token)
      set({
        token: response.token,
        user: response.user,
        status: 'authenticated',
        isSubmitting: false,
        error: null,
      })
      return true
    } catch (err) {
      const normalized = normalizeApiError(err, 'Unable to create your account. Please try again.')
      set({
        isSubmitting: false,
        error: normalized.message,
      })
      return false
    }
  },

  logout: (notice) => {
    writeStoredToken(null)
    set({
      token: null,
      user: null,
      status: 'unauthenticated',
      isSubmitting: false,
      error: null,
      sessionNotice: notice ?? null,
    })
  },

  clearError: () => set({ error: null }),
  clearSessionNotice: () => set({ sessionNotice: null }),
}))

configureApiAuth({
  getToken: () => useAuthStore.getState().token,
  onSessionExpired: () => {
    useAuthStore
      .getState()
      .logout('Your session has expired. Please sign in again to continue.')
  },
})
