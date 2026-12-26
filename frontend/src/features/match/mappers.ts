import type {
  ApiBallEvent,
  ApiMatchSummary,
  ApiScorecardResponse,
  ExtraType,
  Participant,
  SessionStatus,
  TeamSide,
  WicketType,
} from '../../types/match'

const EXTRA_TYPES: readonly ExtraType[] = ['NONE', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE']
const WICKET_TYPES: readonly WicketType[] = [
  'BOWLED',
  'CAUGHT',
  'LBW',
  'RUN_OUT',
  'STUMPED',
  'HIT_WICKET',
]
const SESSION_STATUSES: readonly SessionStatus[] = [
  'NOT_STARTED',
  'RUNNING',
  'COMPLETED',
  'ABANDONED',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function isParticipant(value: unknown): value is Participant {
  if (!isRecord(value)) return false
  return isFiniteInt(value.id) && typeof value.name === 'string' && value.name.length > 0
}

export function isTeamSide(value: unknown): value is TeamSide {
  if (!isRecord(value)) return false
  return (
    isFiniteInt(value.id) &&
    typeof value.name === 'string' &&
    typeof value.shortCode === 'string'
  )
}

export function isApiBallEvent(value: unknown): value is ApiBallEvent {
  if (!isRecord(value)) return false
  if (value.type !== 'ball') return false
  if (typeof value.matchId !== 'string' || value.matchId.length === 0) return false
  if (!isFiniteInt(value.sessionId) || value.sessionId < 0) return false
  if (!isFiniteInt(value.seq) || value.seq < 1) return false
  if (!isFiniteInt(value.innings) || value.innings < 1) return false
  if (!isFiniteInt(value.over) || value.over < 1) return false
  if (!isFiniteInt(value.deliveryNumber) || value.deliveryNumber < 1) return false
  if (!isParticipant(value.striker) || !isParticipant(value.nonStriker) || !isParticipant(value.bowler)) {
    return false
  }
  if (!isFiniteInt(value.runs) || value.runs < 0) return false
  if (!isFiniteInt(value.extras) || value.extras < 0) return false
  if (typeof value.extraType !== 'string' || !EXTRA_TYPES.includes(value.extraType as ExtraType)) {
    return false
  }
  if (typeof value.wicket !== 'boolean') return false
  if (
    value.wicketType !== null &&
    (typeof value.wicketType !== 'string' || !WICKET_TYPES.includes(value.wicketType as WicketType))
  ) {
    return false
  }
  if (typeof value.legal !== 'boolean') return false
  if (!isFiniteInt(value.totalRuns) || value.totalRuns < 0) return false
  if (!isFiniteInt(value.totalWickets) || value.totalWickets < 0) return false
  if (!isFiniteInt(value.legalBalls) || value.legalBalls < 0) return false
  if (typeof value.overs !== 'string') return false
  if (!isFiniteNumber(value.currentRunRate) || value.currentRunRate < 0) return false
  if (typeof value.timestamp !== 'string' || value.timestamp.length === 0) return false
  return true
}

export function isApiMatchSummary(value: unknown): value is ApiMatchSummary {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string') return false
  if (value.sessionId !== null && !isFiniteInt(value.sessionId)) return false
  if (typeof value.status !== 'string' || !SESSION_STATUSES.includes(value.status as SessionStatus)) {
    return false
  }
  if (!isTeamSide(value.teamA) || !isTeamSide(value.teamB)) return false
  if (value.battingTeam !== null && !isTeamSide(value.battingTeam)) return false
  if (value.bowlingTeam !== null && !isTeamSide(value.bowlingTeam)) return false
  if (!isFiniteInt(value.innings) || !isFiniteInt(value.runs) || !isFiniteInt(value.wickets)) {
    return false
  }
  if (!isFiniteInt(value.legalBalls) || typeof value.overs !== 'string') return false
  if (!isFiniteNumber(value.currentRunRate) || !isFiniteInt(value.lastSeq)) return false
  if (value.target !== null && !isFiniteInt(value.target)) return false
  if (value.requiredRunRate !== null && !isFiniteNumber(value.requiredRunRate)) return false
  return true
}

export function isApiScorecardResponse(value: unknown): value is ApiScorecardResponse {
  if (!isRecord(value)) return false
  if (!isApiMatchSummary(value.match)) return false
  if (!isFiniteInt(value.lastSeq) || value.lastSeq < 0) return false
  if (typeof value.format !== 'string' || !isFiniteInt(value.oversPerInnings)) return false
  if (!Array.isArray(value.innings) || !Array.isArray(value.lastSix)) return false
  if (value.striker !== null && !isParticipant(value.striker)) return false
  if (value.nonStriker !== null && !isParticipant(value.nonStriker)) return false
  if (value.bowler !== null && !isParticipant(value.bowler)) return false
  if (typeof value.freeHit !== 'boolean') return false
  if (value.winner !== null && !isTeamSide(value.winner)) return false
  if (value.result !== null && typeof value.result !== 'string') return false
  return true
}

export function mapMatchTitle(summary: ApiMatchSummary, format: string): string {
  return `${summary.teamA.name} vs ${summary.teamB.name} · ${format}`
}

export function mapBallLabel(ball: ApiBallEvent): string {
  if (ball.wicket) return 'W'
  if (ball.extraType === 'WIDE') {
    return ball.extras > 1 ? `${ball.extras}WD` : 'WD'
  }
  if (ball.extraType === 'NO_BALL') {
    return ball.runs > 0 ? `${ball.runs}+NB` : 'NB'
  }
  if (ball.extraType === 'BYE') {
    return `${ball.extras}B`
  }
  if (ball.extraType === 'LEG_BYE') {
    return `${ball.extras}LB`
  }
  return String(ball.runs)
}

export function mapBallDescription(ball: ApiBallEvent): string {
  if (ball.wicket) {
    const typeLabel = ball.wicketType ? ball.wicketType.toLowerCase().replace('_', ' ') : 'wicket'
    return `Wicket! ${ball.striker.name} (${typeLabel}) off ${ball.bowler.name}.`
  }
  if (ball.extraType === 'WIDE') {
    return `Wide ball, ${ball.extras} ${ball.extras === 1 ? 'extra' : 'extras'}.`
  }
  if (ball.extraType === 'NO_BALL') {
    const batText = ball.runs > 0 ? `, plus ${ball.runs} off the bat` : ''
    return `No-ball (${ball.extras} extra${ball.extras === 1 ? '' : 's'}${batText}). Free hit next.`
  }
  if (ball.extraType === 'BYE') {
    return `${ball.extras} ${ball.extras === 1 ? 'bye' : 'byes'}.`
  }
  if (ball.extraType === 'LEG_BYE') {
    return `${ball.extras} ${ball.extras === 1 ? 'leg bye' : 'leg byes'}.`
  }
  if (ball.runs === 6) return `SIX! ${ball.striker.name} clears the rope off ${ball.bowler.name}.`
  if (ball.runs === 4) return `FOUR! ${ball.striker.name} finds the boundary off ${ball.bowler.name}.`
  if (ball.runs === 0) return `Dot ball. ${ball.bowler.name} keeps it tight to ${ball.striker.name}.`
  return `${ball.runs} ${ball.runs === 1 ? 'run' : 'runs'} off the bat.`
}

export function mapAnnouncementText(ball: ApiBallEvent): string {
  const outcome = ball.wicket
    ? 'Wicket'
    : ball.extraType === 'WIDE'
      ? 'Wide'
      : ball.extraType === 'NO_BALL'
        ? 'No ball'
        : ball.runs === 6
          ? 'Six'
          : ball.runs === 4
            ? 'Four'
            : `${ball.runs} ${ball.runs === 1 ? 'run' : 'runs'}`
  return `${ball.overs} overs: ${outcome}. Score ${ball.totalRuns} for ${ball.totalWickets}.`
}

export function mapStatusBadgeLabel(status: SessionStatus): string {
  switch (status) {
    case 'RUNNING':
      return 'RUNNING'
    case 'COMPLETED':
      return 'COMPLETED'
    case 'ABANDONED':
      return 'ABANDONED'
    case 'NOT_STARTED':
      return 'NOT STARTED'
  }
}

export function mapBattingStrikeRate(runs: number, balls: number): string {
  if (balls <= 0) return '—'
  return ((runs / balls) * 100).toFixed(1)
}
