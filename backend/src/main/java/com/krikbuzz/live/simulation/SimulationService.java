package com.krikbuzz.live.simulation;

import com.krikbuzz.live.event.*;
import com.krikbuzz.live.match.*;
import com.krikbuzz.live.prediction.PredictionService;
import com.krikbuzz.live.prediction.PredictionDtos.Leaderboard;
import com.krikbuzz.live.scoring.*;
import com.krikbuzz.live.scoring.CricketScoringEngine.State;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SimulationService {
    private final MatchRepository matches;
    private final BallRepository balls;
    private final MatchLifecycleService lifecycle;
    private final DeliveryGenerator generator;
    private final PredictionService predictions;
    private final ApplicationEventPublisher publisher;
    private final JdbcTemplate db;
    private final long interval;

    public SimulationService(MatchRepository matches, BallRepository balls, MatchLifecycleService lifecycle,
            DeliveryGenerator generator, PredictionService predictions, ApplicationEventPublisher publisher, JdbcTemplate db,
            @Value("${simulator.interval-ms}") long interval) {
        if (interval < 1) throw new IllegalArgumentException("SIMULATOR_INTERVAL_MS must be positive");
        this.matches = matches;
        this.balls = balls;
        this.lifecycle = lifecycle;
        this.generator = generator;
        this.predictions = predictions;
        this.publisher = publisher;
        this.db = db;
        this.interval = interval;
    }

    // A fresh automatic fixture has one interval for predictions before its first delivery.
    @Transactional
    public void prepareDemo() {
        var match = matches.findByIdForUpdate("demo").orElseThrow();
        if (match.isSimulatorEnabled() && match.getLastSeq() == 0 && match.getNextDeliveryAt() == null) {
            lifecycle.resume(match);
            var now = db.queryForObject("select clock_timestamp()", Timestamp.class).toInstant();
            match.setNextDeliveryAt(now.plusMillis(interval));
        }
    }

    @Transactional
    public BallCommittedEvent advance(String id, boolean manual) {
        Match match = matches.findByIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!match.isSimulatorEnabled() || match.getMatchFormat() != MatchFormat.T20
                || match.getOversPerInnings() != 20) {
            if (manual) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            return null;
        }
        // PostgreSQL now() is transaction start time and may predate the lock wait.
        var now = db.queryForObject("select clock_timestamp()", Timestamp.class).toInstant();
        if (!manual && match.getNextDeliveryAt() != null && now.isBefore(match.getNextDeliveryAt())) {
            return null;
        }

        var frame = lifecycle.resume(match);
        var lineup = lifecycle.lineup(frame.getBattingTeam(), frame.getBowlingTeam());
        var before = new State(frame.getTotalRuns(), frame.getWickets(), frame.getLegalBalls(),
                frame.getDeliveriesInOver(), frame.getStriker().getBattingOrder(),
                frame.getNonStriker().getBattingOrder(), frame.getNextBatter(), frame.isFreeHit());
        var outcome = generator.next(before.freeHit());
        var result = CricketScoringEngine.apply(before, outcome, frame.getTarget());
        match.setLastSeq(Math.incrementExact(match.getLastSeq()));
        match.setNextDeliveryAt(now.plusMillis(interval));
        var ball = balls.save(delivery(frame, outcome, result));
        update(frame, result, lineup);
        if (result.finished()) lifecycle.finish(frame);

        var event = BallCommittedEvent.from(ball);
        var events = new ArrayList<Object>();
        events.add(event);
        if (result.overComplete()) events.add(new OverCompletedEvent(event));
        if (result.finished()) events.add(new InningsCompletedEvent(event));
        var session = frame.getSession();
        if (result.overComplete() || result.finished()) {
            var changed = predictions.settle(frame, result.over(), result.finished());
            if (changed != null) events.add(changed);
        }
        if (event.innings() == 1 && result.over() == 1 && result.delivery() == 1) {
            events.add(new LeaderboardChanged(event.seq(), new Leaderboard(id, session.getId(), List.of())));
        }
        if (session.getStatus() == PlayStatus.COMPLETED) {
            var winner = session.getWinnerTeam();
            events.add(new MatchCompletedEvent(event, winner == null ? null : winner.getId(), session.getResultDescription()));
        }
        publishAfterCommit(List.copyOf(events));
        return event;
    }

    private Ball delivery(Innings frame, DeliveryOutcome outcome, CricketScoringEngine.Result result) {
        var ball = new Ball();
        ball.setMatch(frame.getMatch());
        ball.setInnings(frame);
        ball.setSeq(frame.getMatch().getLastSeq());
        ball.setOverNumber(result.over());
        ball.setDeliveryNumber(result.delivery());
        ball.setStriker(frame.getStriker());
        ball.setNonStriker(frame.getNonStriker());
        ball.setBowler(frame.getCurrentBowler());
        ball.setBatterRuns(outcome.runs());
        ball.setExtraType(outcome.extra());
        ball.setExtraRuns(outcome.extras());
        ball.setTotalRuns(outcome.runs() + outcome.extras());
        ball.setLegal(outcome.legal());
        ball.setWicket(outcome.out());
        ball.setWicketType(outcome.wicket());
        if (outcome.out()) ball.setDismissedPlayer(frame.getStriker());
        ball.setLegalBallCountAfter(result.state().legalBalls());
        ball.setScoreAfter(result.state().runs());
        ball.setWicketsAfter(result.state().wickets());
        return ball;
    }

    private void update(Innings frame, CricketScoringEngine.Result result, MatchLifecycleService.Lineup lineup) {
        var state = result.state();
        frame.setTotalRuns(state.runs());
        frame.setWickets(state.wickets());
        frame.setLegalBalls(state.legalBalls());
        frame.setDeliveriesInOver(state.deliveriesInOver());
        frame.setFreeHit(!result.finished() && state.freeHit());
        frame.setNextBatter(state.nextBatter());
        frame.setStriker(lineup.at(state.striker()));
        frame.setNonStriker(lineup.at(state.nonStriker()));
        if (result.overComplete() && !result.finished()) {
            frame.setCurrentBowler(lineup.bowler(state.legalBalls() / 6));
        }
    }

    private void publishAfterCommit(List<Object> events) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                events.forEach(publisher::publishEvent);
            }
        });
    }
}
