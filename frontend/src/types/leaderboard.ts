export interface ApiLeaderboardEntry {
  rank: number
  userId: number
  name: string
  points: number
  correctPredictions: number
  totalPredictions: number
}

export interface ApiLeaderboardResponse {
  matchId: string
  sessionId: number | null
  leaderboard: ApiLeaderboardEntry[]
}

export interface ApiLeaderboardWsEvent {
  type: 'leaderboard'
  matchId: string
  sessionId: number | null
  leaderboard: ApiLeaderboardEntry[]
}
