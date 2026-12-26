export type MatchFormat = 'T20' | 'ODI' | 'TEST'

export type SessionStatus = 'NOT_STARTED' | 'RUNNING' | 'COMPLETED' | 'ABANDONED'

export type InningsStatus = 'RUNNING' | 'COMPLETED' | 'ABANDONED'

export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE'

export type WicketType =
  | 'BOWLED'
  | 'CAUGHT'
  | 'LBW'
  | 'RUN_OUT'
  | 'STUMPED'
  | 'HIT_WICKET'

export interface TeamSide {
  id: number
  name: string
  shortCode: string
}

export interface Participant {
  id: number
  name: string
}

/** Matches ScorecardService.Summary */
export interface ApiMatchSummary {
  id: string
  sessionId: number | null
  status: SessionStatus
  teamA: TeamSide
  teamB: TeamSide
  battingTeam: TeamSide | null
  bowlingTeam: TeamSide | null
  innings: number
  runs: number
  wickets: number
  legalBalls: number
  overs: string
  currentRunRate: number
  target: number | null
  requiredRunRate: number | null
  lastSeq: number
}

/** Matches BallCommittedEvent */
export interface ApiBallEvent {
  type: 'ball'
  matchId: string
  sessionId: number
  seq: number
  innings: number
  over: number
  deliveryNumber: number
  striker: Participant
  nonStriker: Participant
  bowler: Participant
  runs: number
  extras: number
  extraType: ExtraType
  wicket: boolean
  wicketType: WicketType | null
  legal: boolean
  totalRuns: number
  totalWickets: number
  legalBalls: number
  overs: string
  currentRunRate: number
  timestamp: string
}

/** Matches MatchController.Replay */
export interface ApiReplayResponse {
  balls: ApiBallEvent[]
}

/** Matches ScorecardService.Batting */
export interface ApiBattingEntry {
  player: Participant
  runs: number
  balls: number
  fours: number
  sixes: number
  out: boolean
}

/** Matches ScorecardService.Bowling */
export interface ApiBowlingEntry {
  player: Participant
  legalBalls: number
  overs: string
  runs: number
  wickets: number
  wides: number
  noBalls: number
  economy: number
}

/** Matches ScorecardService.InningsCard */
export interface ApiInningsCard {
  innings: number
  status: InningsStatus
  battingTeam: TeamSide
  bowlingTeam: TeamSide
  runs: number
  wickets: number
  legalBalls: number
  overs: string
  extras: number
  target: number | null
  currentRunRate: number
  requiredRunRate: number | null
  remainingBalls: number
  remainingRuns: number | null
  batting: ApiBattingEntry[]
  bowling: ApiBowlingEntry[]
}

/** Matches ScorecardService.Scorecard */
export interface ApiScorecardResponse {
  match: ApiMatchSummary
  lastSeq: number
  format: MatchFormat
  oversPerInnings: number
  innings: ApiInningsCard[]
  striker: Participant | null
  nonStriker: Participant | null
  bowler: Participant | null
  freeHit: boolean
  lastSix: ApiBallEvent[]
  winner: TeamSide | null
  result: string | null
}

export type DeliveryFlashKind = 'wicket' | 'six' | 'four' | 'score' | null
