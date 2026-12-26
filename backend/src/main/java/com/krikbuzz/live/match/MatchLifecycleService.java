package com.krikbuzz.live.match;

import com.krikbuzz.live.scoring.*;
import com.krikbuzz.live.team.*;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;

import static com.krikbuzz.live.scoring.CricketScoringEngine.*;

@Service
public class MatchLifecycleService {
    private final MatchSessionRepository sessions;
    private final InningsRepository innings;
    private final PlayerRepository players;

    public MatchLifecycleService(MatchSessionRepository sessions, InningsRepository innings, PlayerRepository players) {
        this.sessions = sessions;
        this.innings = innings;
        this.players = players;
    }

    public record Lineup(List<Player> batters, List<Player> bowlers) {
        public Player at(int position) { return position == 0 ? null : batters.get(position - 1); }
        public Player bowler(int overs) { return bowlers.get(bowlerIndex(overs, bowlers.size())); }
    }

    public Lineup lineup(Team batting, Team bowling) {
        var batters = players.findByTeamIdOrderByBattingOrder(batting.getId());
        var fielders = players.findByTeamIdOrderByBattingOrder(bowling.getId());
        var bowlers = fielders.stream().filter(p -> p.getPlayingRole() == PlayingRole.BOWLER
                || p.getPlayingRole() == PlayingRole.ALL_ROUNDER).toList();
        if (batters.size() != 11 || fielders.size() != 11 || bowlers.size() < 5) {
            throw new IllegalStateException("Expected two full lineups and five eligible bowlers");
        }
        return new Lineup(batters, bowlers);
    }

    public Innings resume(Match match) {
        var previous = sessions.findFirstByMatchIdOrderBySessionNumberDesc(match.getId());
        if (previous.isPresent() && previous.get().getStatus() == PlayStatus.RUNNING) {
            var current = innings.findBySessionIdOrderByInningsNumber(previous.get().getId()).getLast();
            if (current.getStatus() != PlayStatus.RUNNING) throw new IllegalStateException("Missing active innings");
            return current;
        }
        lineup(match.getTeamB(), match.getTeamA()); // Validate both attacks before starting.
        var session = new MatchSession();
        session.setMatch(match);
        session.setSessionNumber(previous.map(s -> s.getSessionNumber() + 1).orElse(1));
        session.setStatus(PlayStatus.RUNNING);
        return open(sessions.save(session), match.getTeamA(), match.getTeamB(), null);
    }

    private Innings open(MatchSession session, Team batting, Team bowling, Integer target) {
        var roster = lineup(batting, bowling);
        var frame = new Innings();
        frame.setSession(session);
        frame.setMatch(session.getMatch());
        frame.setInningsNumber(target == null ? 1 : 2);
        frame.setBattingTeam(batting);
        frame.setBowlingTeam(bowling);
        frame.setStriker(roster.at(1));
        frame.setNonStriker(roster.at(2));
        frame.setCurrentBowler(roster.bowler(0));
        frame.setTarget(target);
        frame.setStatus(PlayStatus.RUNNING);
        return innings.save(frame);
    }

    public void finish(Innings frame) {
        frame.setStatus(PlayStatus.COMPLETED);
        frame.setEndedAt(Instant.now());
        var session = frame.getSession();
        if (frame.getInningsNumber() == 1) {
            open(session, frame.getBowlingTeam(), frame.getBattingTeam(), target(frame.getTotalRuns()));
            return;
        }
        session.setStatus(PlayStatus.COMPLETED);
        session.setEndedAt(frame.getEndedAt());
        switch (verdict(frame.getTotalRuns(), frame.getTarget())) {
            case CHASE -> win(session, frame.getBattingTeam(), 10 - frame.getWickets(), "wicket");
            case DEFENCE -> win(session, frame.getBowlingTeam(), frame.getTarget() - 1 - frame.getTotalRuns(), "run");
            case TIE -> session.setResultDescription("Match tied");
        }
    }

    private void win(MatchSession session, Team winner, int margin, String unit) {
        session.setWinnerTeam(winner);
        session.setResultDescription(winner.getName() + " won by " + margin + " " + unit + (margin == 1 ? "" : "s"));
    }
}
