export type PredictionBucket = '0-5' | '6-10' | '11+'

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+']

export type PredictionUiState =
  | 'unauthenticated'
  | 'open'
  | 'selected'
  | 'locked'
  | 'correct'
  | 'adjacent'
  | 'incorrect'
  | 'unavailable'

export interface OverPrediction {
  inningsNumber: 1 | 2
  overNumber: number
  bucket: PredictionBucket
  actualRuns?: number | null
  points?: 0 | 3 | 10 | null
  outcome?: 'CORRECT' | 'ADJACENT' | 'INCORRECT' | 'PENDING'
  submittedAt: string
}
