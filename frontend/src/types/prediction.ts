export type PredictionBucket = '0-5' | '6-10' | '11+'

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+']

export type PredictionStatus = 'PENDING' | 'SCORED' | 'VOID'

export type PredictionOutcome = 'CORRECT' | 'ADJACENT' | 'INCORRECT' | 'PENDING' | 'VOID'

export type PredictionUiState =
  | 'loading'
  | 'unauthenticated'
  | 'unavailable'
  | 'no_over'
  | 'open'
  | 'selected'
  | 'locked'
  | 'correct'
  | 'adjacent'
  | 'incorrect'
  | 'void'

export interface SubmitPredictionRequest {
  innings: number
  over: number
  bucket: PredictionBucket
  sessionId?: number
}

/** Matches PredictionDtos.Receipt returned by POST /api/matches/{id}/predictions (HTTP 201) */
export interface PredictionReceipt {
  id: number
  matchId: string
  sessionId: number
  innings: number
  over: number
  bucket: PredictionBucket
  pointsEarned: number | null
  status: PredictionStatus
}

export interface PredictionHistoryItem {
  id: number
  innings: number
  over: number
  bucket: PredictionBucket
  actualRuns: number | null
  actualBucket: PredictionBucket | null
  pointsEarned: number | null
  status: PredictionStatus
}

export interface MyPredictionsResponse {
  matchId: string
  sessionId: number | null
  innings: number | null
  eligibleOver: number | null
  canPredict: boolean
  currentPrediction: PredictionHistoryItem | null
  totalPoints: number
  history: PredictionHistoryItem[]
}
