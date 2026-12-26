export interface LeaderboardEntry {
  rank: number
  userId: number
  userName: string
  points: number
  predictionsCount: number
  correctCount: number
  isCurrentUser?: boolean
}
