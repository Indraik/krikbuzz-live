import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import type { ApiErrorResponse, NormalizedApiError } from '../types/common'

type TokenGetter = () => string | null
type UnauthorizedHandler = () => void

let getAuthToken: TokenGetter = () => null
let onUnauthorized: UnauthorizedHandler | null = null

export interface AppAxiosRequestConfig extends AxiosRequestConfig {
  /** Skip global session-expired logout on 401 (used for optional/unmatched public probes). */
  skipAuthExpiry?: boolean
}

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
      const skipAuthExpiry = Boolean((error.config as AppAxiosRequestConfig | undefined)?.skipAuthExpiry)
      const isAuthEntryRoute =
        url.includes('/auth/login') || url.includes('/auth/signup')

      if (status === 401 && !isAuthEntryRoute && !skipAuthExpiry && getAuthToken()) {
        onUnauthorized?.()
      }
    }
    return Promise.reject(error)
  },
)

export function extractRetryAfterSeconds(error: unknown): number | null {
  if (!(error instanceof AxiosError) || !error.response) return null
  const data = error.response.data as { retryAfterSeconds?: unknown } | undefined
  if (typeof data?.retryAfterSeconds === 'number' && Number.isFinite(data.retryAfterSeconds) && data.retryAfterSeconds > 0) {
    return Math.ceil(data.retryAfterSeconds)
  }
  const header = error.response.headers?.['retry-after']
  if (typeof header === 'string') {
    const parsed = Number(header.trim())
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed)
    }
    const asDate = Date.parse(header)
    if (!Number.isNaN(asDate)) {
      const diffSec = Math.ceil((asDate - Date.now()) / 1000)
      if (diffSec > 0) return diffSec
    }
  }
  return null
}

export function normalizeApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): NormalizedApiError {
  if (axios.isCancel(error)) {
    return { status: null, message: 'Request cancelled.', isNetworkError: false }
  }

  if (error instanceof AxiosError) {
    if (!error.response) {
      return {
        status: null,
        message: 'Unable to reach the server. Please check your connection and try again.',
        isNetworkError: true,
      }
    }

    const status = error.response.status
    const data = error.response.data as Partial<ApiErrorResponse> | undefined
    const serverMessage = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : null

    if (status === 409) {
      return { status, message: serverMessage ?? 'This action could not be completed due to a conflict.', isNetworkError: false }
    }
    if (status === 401) {
      return { status, message: serverMessage ?? 'Please sign in to continue.', isNetworkError: false }
    }
    if (status === 403) {
      return { status, message: serverMessage ?? 'You do not have permission to perform this action.', isNetworkError: false }
    }
    if (status === 400) {
      return { status, message: serverMessage ?? 'Please check the details you entered and try again.', isNetworkError: false }
    }
    if (status === 422) {
      return { status, message: serverMessage ?? 'Your message could not be posted. Please keep discussion respectful.', isNetworkError: false }
    }
    if (status === 429) {
      return { status, message: serverMessage ?? 'You are sending messages too quickly. Please wait a moment.', isNetworkError: false }
    }
    if (status === 503) {
      return { status, message: 'Chat moderation is temporarily unavailable. Please try again shortly.', isNetworkError: false }
    }
    if (status >= 500) {
      return { status, message: 'Something went wrong on our side. Please try again shortly.', isNetworkError: false }
    }

    return { status, message: serverMessage ?? fallback, isNetworkError: false }
  }

  return { status: null, message: fallback, isNetworkError: false }
}
