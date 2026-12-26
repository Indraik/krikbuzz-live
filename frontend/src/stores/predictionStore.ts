import { create } from 'zustand'
import { normalizeApiError } from '../api/client'
import {
  DEFAULT_MATCH_ID,
  fetchMyPredictions,
  submitPrediction as submitPredictionApi,
} from '../api/match'
import {
  buildPredictionRequest,
  isMyPredictionsResponse,
  isPredictionHistoryItem,
} from '../features/predictions/mappers'
import type { MyPredictionsResponse, PredictionBucket } from '../types/prediction'
import { useAuthStore } from './authStore'

interface PredictionStore {
  matchId: string
  data: MyPredictionsResponse | null
  loading: boolean
  submitting: boolean
  error: string | null
  conflictMessage: string | null
  unavailable: boolean
  loadMyPredictions: (matchId?: string) => Promise<void>
  submit: (matchId: string, innings: number, over: number, bucket: PredictionBucket) => Promise<boolean>
  clearConflict: () => void
  reset: () => void
}

let fetchRequestId = 0

export const usePredictionStore = create<PredictionStore>((set, get) => ({
  matchId: DEFAULT_MATCH_ID,
  data: null,
  loading: false,
  submitting: false,
  error: null,
  conflictMessage: null,
  unavailable: false,

  loadMyPredictions: async (matchId = DEFAULT_MATCH_ID) => {
    const isAuthenticated = useAuthStore.getState().status === 'authenticated'
    if (!isAuthenticated) {
      set({ data: null, loading: false, error: null, unavailable: false, conflictMessage: null })
      return
    }

    const reqId = ++fetchRequestId
    const showLoader = get().data === null
    if (showLoader) {
      set({ loading: true, error: null })
    }

    try {
      const response = await fetchMyPredictions(matchId)
      if (reqId !== fetchRequestId) return
      if (!isMyPredictionsResponse(response)) {
        throw new Error('Unexpected prediction eligibility response format.')
      }

      set({
        matchId,
        data: response,
        loading: false,
        error: null,
        unavailable: false,
      })
    } catch (err) {
      if (reqId !== fetchRequestId) return
      const normalized = normalizeApiError(err, 'Unable to load your predictions.')
      const isPendingEndpoint = normalized.status === 404 || normalized.status === 501
      set({
        loading: false,
        unavailable: isPendingEndpoint,
        error: isPendingEndpoint ? null : normalized.message,
      })
    }
  },

  submit: async (matchId, innings, over, bucket) => {
    // Immediate synchronous guard prevents duplicate submissions while pending.
    if (get().submitting) return false

    const isAuthenticated = useAuthStore.getState().status === 'authenticated'
    if (!isAuthenticated) {
      set({ error: 'Please log in to submit a prediction.' })
      return false
    }

    set({ submitting: true, error: null, conflictMessage: null })
    try {
      const payload = buildPredictionRequest(innings, over, bucket)
      const result = await submitPredictionApi(matchId, payload)

      if (isMyPredictionsResponse(result)) {
        set({ data: result, submitting: false, error: null, conflictMessage: null, unavailable: false })
      } else if (isPredictionHistoryItem(result)) {
        const current = get().data
        if (current) {
          const nextHistory = [
            result,
            ...current.history.filter((h) => h.id !== result.id),
          ]
          set({
            data: {
              ...current,
              canPredict: false,
              currentPrediction: result,
              history: nextHistory,
            },
            submitting: false,
            error: null,
            conflictMessage: null,
            unavailable: false,
          })
        } else {
          set({ submitting: false })
        }
        // Refresh authoritative eligibility from backend after successful submission.
        void get().loadMyPredictions(matchId)
      } else {
        set({ submitting: false })
        void get().loadMyPredictions(matchId)
      }
      return true
    } catch (err) {
      const normalized = normalizeApiError(err, 'Could not submit your prediction. Please try again.')
      if (normalized.status === 409) {
        set({
          submitting: false,
          conflictMessage: normalized.message || 'This over is no longer open for prediction.',
          error: null,
        })
        // HTTP 409: immediately refresh current eligibility from backend.
        void get().loadMyPredictions(matchId)
        return false
      }

      const isPendingEndpoint = normalized.status === 404 || normalized.status === 501
      set({
        submitting: false,
        unavailable: isPendingEndpoint,
        error: isPendingEndpoint ? null : normalized.message,
      })
      return false
    }
  },

  clearConflict: () => set({ conflictMessage: null }),

  reset: () => {
    fetchRequestId += 1
    set({
      data: null,
      loading: false,
      submitting: false,
      error: null,
      conflictMessage: null,
      unavailable: false,
    })
  },
}))
