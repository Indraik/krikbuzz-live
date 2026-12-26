package com.krikbuzz.live.scoring;

import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.event.BallCommittedEvent.Participant;
import com.krikbuzz.live.match.*;
import com.krikbuzz.live.team.Team;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static com.krikbuzz.live.scoring.CricketScoringEngine.*;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ScorecardService {
    private final MatchRepository matches;
    private final MatchSessionRepository sessions;
    private final InningsRepository innings;
    private final BallRepository balls;

    public ScorecardService(MatchRepository matches, MatchSessionRepository sessions,
                            InningsRepository innings, BallRepository balls) {
        this.matches = matches;
        this.sessions = sessions;
        this.innings = innings;
        this.balls = balls;
    }

    public record Side(long id, String name, String shortCode) {
        static Side of(Team team) {
            return team == null ? null : new Side(team.getId(), team.getName(), team.getShortCode());
        }
    }

    public record Summary(String id, Long sessionId, String status, Side teamA, Side teamB, Side battingTeam,
            Side bowlingTeam, int innings, int runs, int wickets, int legalBalls, String overs,
            double currentRunRate, Integer target, Double requiredRunRate, long lastSeq) {}

    public record Scorecard(Summary match, long lastSeq, MatchFormat format, int oversPerInnings,
            List<InningsCard> innings, Participant striker, Participant nonStriker, Participant bowler,
            boolean freeHit, List<BallCommittedEvent> lastSix, Side winner, String result) {}

    public record InningsCard(int innings, PlayStatus status, Side battingTeam, Side bowlingTeam,
            int runs, int wickets, int legalBalls, String overs, int extras, Integer target,
            double currentRunRate, Double requiredRunRate, int remainingBalls, Integer remainingRuns,
            List<Batting> batting, List<Bowling> bowling) {}

    public record Batting(Participant player, int runs, int balls, int fours, int sixes, boolean out) {}
    public record Bowling(Participant player, int legalBalls, String overs, int runs, int wickets,
                          int wides, int noBalls, double economy) {}

    public List<Summary> matches() {
        var latest = innings.latestPerMatch().stream()
                .collect(Collectors.toMap(i -> i.getMatch().getId(), Function.identity()));
        return matches.findAll().stream().sorted(Comparator.comparing(Match::getId))
                .map(m -> summary(m, latest.get(m.getId()))).toList();
    }

    public List<BallCommittedEvent> replay(String id, long since) {
        if (since < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (!matches.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return balls.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(id, since).stream()
                .map(BallCommittedEvent::from).toList();
    }

    public record Snapshot(Scorecard card, List<BallCommittedEvent> deliveries) {}

    public Scorecard scorecard(String id) {
        return snapshot(id, null).card();
    }

    public Snapshot snapshot(String id, Long sessionId) {
        var match = matches.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var session = sessionId == null ? sessions.findFirstByMatchIdOrderBySessionNumberDesc(id).orElse(null)
                : sessions.findById(sessionId).filter(s -> s.getMatch().getId().equals(id))
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<Innings> frames = session == null ? List.of() : innings.findBySessionIdOrderByInningsNumber(session.getId());
        List<Ball> history = session == null ? List.of() : balls.findByInningsSessionIdOrderBySeqAsc(session.getId());
        var current = frames.isEmpty() ? null : frames.getLast();
        boolean live = current != null && current.getStatus() == PlayStatus.RUNNING;
        var grouped = history.stream().collect(Collectors.groupingBy(b -> b.getInnings().getId()));
        var cards = frames.stream().map(i -> card(i, grouped.getOrDefault(i.getId(), List.of()))).toList();
        var deliveries = history.stream().map(BallCommittedEvent::from).toList();
        var card = new Scorecard(summary(match, current), match.getLastSeq(), match.getMatchFormat(),
                match.getOversPerInnings(), cards, live ? Participant.of(current.getStriker()) : null,
                live ? Participant.of(current.getNonStriker()) : null, live ? Participant.of(current.getCurrentBowler()) : null,
                live && current.isFreeHit(), deliveries.subList(Math.max(0, deliveries.size() - 6), deliveries.size()),
                session == null ? null : Side.of(session.getWinnerTeam()),
                session == null ? null : session.getResultDescription());
        return new Snapshot(card, deliveries);
    }

    private Summary summary(Match match, Innings frame) {
        var a = Side.of(match.getTeamA());
        var b = Side.of(match.getTeamB());
        if (frame == null) {
            return new Summary(match.getId(), null, "NOT_STARTED", a, b, null, null, 0, 0, 0, 0,
                    "0.0", 0, null, null, match.getLastSeq());
        }
        return new Summary(match.getId(), frame.getSession().getId(), frame.getSession().getStatus().name(),
                a, b, Side.of(frame.getBattingTeam()), Side.of(frame.getBowlingTeam()), frame.getInningsNumber(),
                frame.getTotalRuns(), frame.getWickets(), frame.getLegalBalls(), overs(frame.getLegalBalls()),
                rate(frame.getTotalRuns(), frame.getLegalBalls()), frame.getTarget(), requiredRate(frame), match.getLastSeq());
    }

    private int remaining(Innings frame) {
        return frame.getMatch().getOversPerInnings() * 6 - frame.getLegalBalls();
    }

    private Integer needed(Innings frame) {
        return frame.getTarget() == null ? null : Math.max(0, frame.getTarget() - frame.getTotalRuns());
    }

    private Double requiredRate(Innings frame) {
        if (frame.getTarget() == null || frame.getStatus() != PlayStatus.RUNNING || remaining(frame) == 0) return null;
        return rate(needed(frame), remaining(frame));
    }

    private InningsCard card(Innings frame, List<Ball> history) {
        Map<Participant, Batting> batters = new LinkedHashMap<>();
        Map<Participant, Bowling> attack = new LinkedHashMap<>();
        int extras = 0;
        for (Ball ball : history) {
            var striker = Participant.of(ball.getStriker());
            var partner = Participant.of(ball.getNonStriker());
            var bowler = Participant.of(ball.getBowler());
            extras += ball.getExtraRuns();
            int runs = ball.getBatterRuns();
            boolean wide = ball.getExtraType() == ExtraType.WIDE;
            boolean noBall = ball.getExtraType() == ExtraType.NO_BALL;
            var bat = batters.getOrDefault(striker, empty(striker));
            batters.put(striker, new Batting(striker, bat.runs + runs, bat.balls + (wide ? 0 : 1),
                    bat.fours + (runs == 4 ? 1 : 0), bat.sixes + (runs == 6 ? 1 : 0), ball.isWicket()));
            batters.putIfAbsent(partner, empty(partner));
            var figures = attack.getOrDefault(bowler, new Bowling(bowler, 0, "0.0", 0, 0, 0, 0, 0));
            int legal = figures.legalBalls + (ball.isLegal() ? 1 : 0);
            int conceded = figures.runs + runs + (wide || noBall ? ball.getExtraRuns() : 0);
            attack.put(bowler, new Bowling(bowler, legal, overs(legal), conceded,
                    figures.wickets + (ball.isWicket() ? 1 : 0), figures.wides + (wide ? 1 : 0),
                    figures.noBalls + (noBall ? 1 : 0), rate(conceded, legal)));
        }
        if (frame.getStatus() == PlayStatus.RUNNING) {
            var striker = Participant.of(frame.getStriker());
            var partner = Participant.of(frame.getNonStriker());
            batters.putIfAbsent(striker, empty(striker));
            batters.putIfAbsent(partner, empty(partner));
        }
        return new InningsCard(frame.getInningsNumber(), frame.getStatus(), Side.of(frame.getBattingTeam()),
                Side.of(frame.getBowlingTeam()), frame.getTotalRuns(), frame.getWickets(), frame.getLegalBalls(),
                overs(frame.getLegalBalls()), extras, frame.getTarget(), rate(frame.getTotalRuns(), frame.getLegalBalls()),
                requiredRate(frame), remaining(frame), needed(frame), List.copyOf(batters.values()), List.copyOf(attack.values()));
    }

    private Batting empty(Participant player) {
        return new Batting(player, 0, 0, 0, 0, false);
    }
}
