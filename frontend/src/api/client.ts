import axios, { AxiosError } from 'axios'
import type { ApiErrorResponse, NormalizedApiError } from '../types/common'

type TokenGetter = () => string | null
type UnauthorizedHandler = () => void

let getAuthToken: TokenGetter = () => null
let onUnauthorized: UnauthorizedHandler | null = null

export function configureApiAuth(options: {
  getToken: TokenGetter
  onSessionExpired: UnauthorizedHandler
}) {
  getAuthToken = options.getToken
  onUnauthorized = options.onSessionExpired
}

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      const url = error.config?.url ?? ''
      const isAuthEntryRoute =
        url.includes('/auth/login') || url.includes('/auth/signup')

      if (status === 401 && !isAuthEntryRoute && getAuthToken()) {
        onUnauthorized?.()
      }
    }
    return Promise.reject(error)
  },
)

export function normalizeApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): NormalizedApiError {
  if (axios.isCancel(error)) {
    return { status: null, message: 'Request cancelled.', isNetworkError: false }
  }

  if (error instanceof AxiosError) {
    if (!error.response) {
      return {
        status: null,
        message: 'Unable to reach the Krikbuzz Live server. Check that the backend is running and try again.',
        isNetworkError: true,
      }
    }

    const status = error.response.status
    const data = error.response.data as Partial<ApiErrorResponse> | undefined
    const serverMessage = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : null

    if (status === 409) {
      return { status, message: serverMessage ?? 'This email address is already registered.', isNetworkError: false }
    }
    if (status === 401) {
      return { status, message: serverMessage ?? 'Invalid email or password.', isNetworkError: false }
    }
    if (status === 403) {
      return { status, message: serverMessage ?? 'You do not have permission to perform this action.', isNetworkError: false }
    }
    if (status === 400) {
      return { status, message: serverMessage ?? 'Please check the details you entered and try again.', isNetworkError: false }
    }
    if (status === 429) {
      return { status, message: 'Too many requests. Please wait a moment and try again.', isNetworkError: false }
    }
    if (status >= 500) {
      return { status, message: 'The server encountered an error. Please try again shortly.', isNetworkError: false }
    }

    return { status, message: serverMessage ?? fallback, isNetworkError: false }
  }

  return { status: null, message: fallback, isNetworkError: false }
}
