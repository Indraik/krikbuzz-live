import {
  PREDICTION_BUCKETS,
  type MyPredictionsResponse,
  type PredictionBucket,
  type PredictionHistoryItem,
  type PredictionOutcome,
  type PredictionStatus,
  type SubmitPredictionRequest,
} from '../../types/prediction.ts'

const PREDICTION_STATUSES: readonly PredictionStatus[] = ['PENDING', 'SCORED', 'VOID']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value)
}

export function isPredictionBucket(value: unknown): value is PredictionBucket {
  return typeof value === 'string' && PREDICTION_BUCKETS.includes(value as PredictionBucket)
}

export function isPredictionStatus(value: unknown): value is PredictionStatus {
  return typeof value === 'string' && PREDICTION_STATUSES.includes(value as PredictionStatus)
}

export function isPredictionHistoryItem(value: unknown): value is PredictionHistoryItem {
  if (!isRecord(value)) return false
  if (!isFiniteInt(value.id) || !isFiniteInt(value.innings) || !isFiniteInt(value.over)) {
    return false
  }
  if (!isPredictionBucket(value.bucket)) return false
  if (value.actualRuns !== null && !isFiniteInt(value.actualRuns)) return false
  if (value.actualBucket !== null && !isPredictionBucket(value.actualBucket)) return false
  if (value.pointsEarned !== null && !isFiniteInt(value.pointsEarned)) return false
  if (!isPredictionStatus(value.status)) return false
  return true
}

export function isMyPredictionsResponse(value: unknown): value is MyPredictionsResponse {
  if (!isRecord(value)) return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (value.sessionId !== null && !isFiniteInt(value.sessionId)) return false
  if (value.innings !== null && !isFiniteInt(value.innings)) return false
  if (value.eligibleOver !== null && !isFiniteInt(value.eligibleOver)) return false
  if (typeof value.canPredict !== 'boolean') return false
  if (value.currentPrediction !== null && !isPredictionHistoryItem(value.currentPrediction)) {
    return false
  }
  if (!isFiniteInt(value.totalPoints) || value.totalPoints < 0) return false
  if (!Array.isArray(value.history) || !value.history.every(isPredictionHistoryItem)) {
    return false
  }
  return true
}

/**
 * Maps validated UI selection into the documented prediction request body.
 * Intentionally omits optional sessionId until confirmed in docs/API.md.
 */
export function buildPredictionRequest(
  innings: number,
  over: number,
  bucket: PredictionBucket,
): SubmitPredictionRequest {
  return {
    innings,
    over,
    bucket,
  }
}

export function derivePredictionOutcome(entry: PredictionHistoryItem): PredictionOutcome {
  if (entry.status === 'PENDING') return 'PENDING'
  if (entry.status === 'VOID') return 'VOID'
  if (entry.pointsEarned === 10) return 'CORRECT'
  if (entry.pointsEarned === 3) return 'ADJACENT'
  return 'INCORRECT'
}

export function formatPredictionPoints(entry: PredictionHistoryItem): string {
  if (entry.status === 'PENDING') return 'Pending'
  if (entry.status === 'VOID') return 'Void'
  const pts = entry.pointsEarned ?? 0
  return `+${pts}`
}

export function getBucketRangeLabel(bucket: PredictionBucket): string {
  switch (bucket) {
    case '0-5':
      return '0-5 runs'
    case '6-10':
      return '6-10 runs'
    case '11+':
      return '11+ runs'
  }
}
