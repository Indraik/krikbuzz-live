import type { ApiScorecardResponse } from '../types/match.ts'

export const OFFLINE_DB_NAME = 'krikbuzz_offline_v1'
export const OFFLINE_STORE_NAME = 'scorecards'
export const MAX_STORED_SCORECARDS = 5

export interface StoredScorecardRecord {
  matchId: string
  sessionId: number | null
  lastSeq: number
  savedAt: string
  scorecard: ApiScorecardResponse
}

/**
 * Pure freshness check: never overwrite a newer verified snapshot with a stale one.
 * Same-seq refreshes are permitted so updated batting/bowling/result figures persist.
 */
export function shouldPersistSnapshot(
  existing: Pick<StoredScorecardRecord, 'lastSeq' | 'sessionId'> | null,
  incoming: Pick<StoredScorecardRecord, 'lastSeq' | 'sessionId'>,
): boolean {
  if (!existing) return true
  if (
    existing.sessionId !== null &&
    incoming.sessionId !== null &&
    incoming.sessionId < existing.sessionId
  ) {
    return false
  }
  return incoming.lastSeq >= existing.lastSeq
}

/**
 * Pure bounding helper keeping at most `maxCount` most recently updated match records.
 */
export function pruneStoredSnapshots(
  records: StoredScorecardRecord[],
  maxCount = MAX_STORED_SCORECARDS,
): StoredScorecardRecord[] {
  if (records.length <= maxCount) return []
  const sorted = [...records].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
  return sorted.slice(maxCount)
}

export function createStoredRecord(
  scorecard: ApiScorecardResponse,
  savedAt = new Date().toISOString(),
): StoredScorecardRecord {
  return {
    matchId: scorecard.match.id,
    sessionId: scorecard.match.sessionId,
    lastSeq: scorecard.lastSeq,
    savedAt,
    // Store only public scorecard data — never tokens, emails, predictions, chat, or AI prompts.
    scorecard: {
      match: scorecard.match,
      lastSeq: scorecard.lastSeq,
      format: scorecard.format,
      oversPerInnings: scorecard.oversPerInnings,
      innings: scorecard.innings,
      striker: scorecard.striker,
      nonStriker: scorecard.nonStriker,
      bowler: scorecard.bowler,
      freeHit: scorecard.freeHit,
      lastSix: scorecard.lastSix.slice(-6),
      winner: scorecard.winner,
      result: scorecard.result,
    },
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(OFFLINE_DB_NAME, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
          db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'matchId' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function loadOfflineScorecard(
  matchId: string,
): Promise<StoredScorecardRecord | null> {
  const db = await openDatabase()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly')
      const store = tx.objectStore(OFFLINE_STORE_NAME)
      const req = store.get(matchId)
      req.onsuccess = () => {
        db.close()
        const result = req.result as StoredScorecardRecord | undefined
        resolve(result ?? null)
      }
      req.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

export async function saveOfflineScorecard(
  scorecard: ApiScorecardResponse,
  savedAt = new Date().toISOString(),
): Promise<boolean> {
  const db = await openDatabase()
  if (!db) return false

  const candidate = createStoredRecord(scorecard, savedAt)
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite')
      const store = tx.objectStore(OFFLINE_STORE_NAME)
      const getAllReq = store.getAll()

      getAllReq.onsuccess = () => {
        const all = (getAllReq.result as StoredScorecardRecord[]) ?? []
        const existing = all.find((r) => r.matchId === candidate.matchId) ?? null
        if (!shouldPersistSnapshot(existing, candidate)) {
          db.close()
          resolve(false)
          return
        }

        store.put(candidate)
        const nextAll = [...all.filter((r) => r.matchId !== candidate.matchId), candidate]
        const toDelete = pruneStoredSnapshots(nextAll, MAX_STORED_SCORECARDS)
        for (const old of toDelete) {
          store.delete(old.matchId)
        }
      }

      tx.oncomplete = () => {
        db.close()
        resolve(true)
      }
      tx.onerror = () => {
        db.close()
        resolve(false)
      }
    } catch {
      db.close()
      resolve(false)
    }
  })
}
