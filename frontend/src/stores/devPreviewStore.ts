import { create } from 'zustand'
import type { ApiInningsSummary, AskMessage } from '../types/ask'
import type { ApiChatMessage } from '../types/chat'
import type { ApiLeaderboardEntry } from '../types/leaderboard'
import type { ApiScorecardResponse } from '../types/match'
import type { MyPredictionsResponse, PredictionBucket } from '../types/prediction'

/**
 * Dev fixture preview stays hidden even in normal `npm run dev` unless
 * explicitly opted in via `VITE_ENABLE_DEV_PREVIEW=true`.
 */
export const isDevPreviewAllowed =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_PREVIEW === 'true'

export interface DevPreviewData {
  scorecard: ApiScorecardResponse
  leaderboard: ApiLeaderboardEntry[]
  chatMessages: ApiChatMessage[]
  predictions: MyPredictionsResponse
  summary?: ApiInningsSummary
  askMessages?: AskMessage[]
}

interface DevPreviewState {
  enabled: boolean
  loading: boolean
  data: DevPreviewData | null
  enablePreview: () => Promise<void>
  disablePreview: () => void
  selectPreviewBucket: (bucket: PredictionBucket) => void
}

export const useDevPreviewStore = create<DevPreviewState>((set) => ({
  enabled: false,
  loading: false,
  data: null,

  enablePreview: async () => {
    if (!isDevPreviewAllowed) return
    set({ loading: true })
    const mod = await import('../dev/previewFixtures')
    set({
      enabled: true,
      loading: false,
      data: mod.createPreviewFixtures(),
    })
  },

  disablePreview: () => {
    set({ enabled: false, loading: false, data: null })
  },

  selectPreviewBucket: (bucket) => {
    if (!isDevPreviewAllowed) return
    set((state) => {
      if (!state.data || state.data.predictions.eligibleOver === null) return state
      const item = {
        id: 999,
        innings: state.data.predictions.innings ?? 2,
        over: state.data.predictions.eligibleOver,
        bucket,
        actualRuns: null,
        actualBucket: null,
        pointsEarned: null,
        status: 'PENDING' as const,
      }
      return {
        data: {
          ...state.data,
          predictions: {
            ...state.data.predictions,
            canPredict: false,
            currentPrediction: item,
            history: [item, ...state.data.predictions.history.filter((h) => h.id !== 999)],
          },
        },
      }
    })
  },
}))
