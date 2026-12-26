import {
  PREDICTION_BUCKETS,
  type MyPredictionsResponse,
  type PredictionBucket,
  type PredictionHistoryItem,
  type PredictionOutcome,
  type PredictionReceipt,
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

export function isPredictionReceipt(value: unknown): value is PredictionReceipt {
  if (!isRecord(value)) return false
  if (!isFiniteInt(value.id) || value.id < 1) return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!isFiniteInt(value.sessionId) || value.sessionId < 1) return false
  if (!isFiniteInt(value.innings) || !isFiniteInt(value.over)) return false
  if (!isPredictionBucket(value.bucket)) return false
  if (value.pointsEarned !== null && !isFiniteInt(value.pointsEarned)) return false
  if (!isPredictionStatus(value.status)) return false
  return true
}

export function mapReceiptToHistoryItem(receipt: PredictionReceipt): PredictionHistoryItem {
  return {
    id: receipt.id,
    innings: receipt.innings,
    over: receipt.over,
    bucket: receipt.bucket,
    actualRuns: null,
    actualBucket: null,
    pointsEarned: receipt.pointsEarned,
    status: receipt.status,
  }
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
 * Maps validated UI selection into the authoritative POST /api/matches/{id}/predictions body.
 * Includes optional positive `sessionId` (documented in docs/API.md) to prevent delayed
 * submissions from landing in a new session after rollover.
 */
export function buildPredictionRequest(
  innings: number,
  over: number,
  bucket: PredictionBucket,
  sessionId?: number | null,
): SubmitPredictionRequest {
  const payload: SubmitPredictionRequest = {
    innings,
    over,
    bucket,
  }
  if (typeof sessionId === 'number' && Number.isInteger(sessionId) && sessionId > 0) {
    payload.sessionId = sessionId
  }
  return payload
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
