export type MatchFormat = 'T20' | 'ODI' | 'TEST'

export type PlayStatus = 'SCHEDULED' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED' | 'AWAITING_START'

export type ExtraType = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null

export type WicketType =
  | 'BOWLED'
  | 'CAUGHT'
  | 'LBW'
  | 'RUN_OUT'
  | 'STUMPED'
  | 'HIT_WICKET'
  | null

export interface TeamInfo {
  id: number
  name: string
  shortName: string
  colorHex?: string
}

export interface BatterSnapshot {
  playerId: number
  name: string
  runs: number
  balls: number
  fours: number
  sixes: number
  strikeRate: number
  isOnStrike: boolean
  dismissal?: string | null
  battingStatus: 'NOT_OUT' | 'OUT' | 'DID_NOT_BAT'
}

export interface BowlerSnapshot {
  playerId: number
  name: string
  overs: string
  maidens: number
  runs: number
  wickets: number
  economy: number
  isCurrent?: boolean
}

export interface InningsScorecard {
  inningsNumber: 1 | 2
  battingTeam: TeamInfo
  bowlingTeam: TeamInfo
  runs: number
  wickets: number
  overs: string
  extras: number
  batters: BatterSnapshot[]
  bowlers: BowlerSnapshot[]
}

export interface BallEvent {
  seq: number
  inningsNumber: 1 | 2
  overNumber: number
  deliveryNumber: number
  label: string
  runsOffBat: number
  extraRuns: number
  totalRuns: number
  extraType: ExtraType
  wicketType: WicketType
  batterName: string
  bowlerName: string
  scoreAfter: number
  wicketsAfter: number
  commentary: string
  commentarySource?: 'GENERATED' | 'CACHED_AI' | 'FALLBACK' | null
  timestamp: string
}

export interface MatchSummary {
  id: string
  title: string
  venue: string
  format: MatchFormat
  oversPerInnings: number
  status: PlayStatus
  statusText: string
  teamA: TeamInfo
  teamB: TeamInfo
  battingTeam: TeamInfo | null
  bowlingTeam: TeamInfo | null
  inningsNumber: 1 | 2 | null
  score: number
  wickets: number
  overs: string
  legalBalls: number
  currentRunRate: number | null
  requiredRunRate: number | null
  target: number | null
  runsRequired: number | null
  ballsRemaining: number | null
  firstInningsScore?: {
    teamShortName: string
    runs: number
    wickets: number
    overs: string
  } | null
  currentBatters: BatterSnapshot[]
  currentBowler: BowlerSnapshot | null
  recentBalls: BallEvent[]
  lastSeq: number
  updatedAt: string | null
}
