import { create } from 'zustand'
import type { AskAnswer } from '../types/ask'
import type { ChatMessageItem } from '../types/chat'
import type { LeaderboardEntry } from '../types/leaderboard'
import type { InningsScorecard, MatchSummary } from '../types/match'
import type { OverPrediction, PredictionBucket } from '../types/prediction'

export interface DevPreviewData {
  match: MatchSummary
  scorecards: InningsScorecard[]
  leaderboard: LeaderboardEntry[]
  chatMessages: ChatMessageItem[]
  prediction: {
    inningsNumber: 1 | 2
    overNumber: number
    existing: OverPrediction | null
    sampleHistory: OverPrediction[]
  }
  sampleAsk: AskAnswer
}

interface DevPreviewState {
  enabled: boolean
  loading: boolean
  data: DevPreviewData | null
  enablePreview: () => Promise<void>
  disablePreview: () => void
  selectPreviewBucket: (bucket: PredictionBucket) => void
}

/**
 * Explicitly opt-in development-only visual preview store.
 * Guarded by `import.meta.env.DEV` so fixture code is completely excluded from production builds.
 */
export const useDevPreviewStore = create<DevPreviewState>((set) => ({
  enabled: false,
  loading: false,
  data: null,

  enablePreview: async () => {
    if (!import.meta.env.DEV) return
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
    if (!import.meta.env.DEV) return
    set((state) => {
      if (!state.data) return state
      return {
        data: {
          ...state.data,
          prediction: {
            ...state.data.prediction,
            existing: {
              inningsNumber: state.data.prediction.inningsNumber,
              overNumber: state.data.prediction.overNumber,
              bucket,
              outcome: 'PENDING',
              submittedAt: new Date().toISOString(),
            },
          },
        },
      }
    })
  },
}))
