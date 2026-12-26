package com.krikbuzz.live.prediction;

import com.krikbuzz.live.auth.UserRepository;
import com.krikbuzz.live.event.LeaderboardChanged;
import com.krikbuzz.live.match.*;
import com.krikbuzz.live.prediction.PredictionDtos.*;
import com.krikbuzz.live.scoring.BallRepository;
import com.krikbuzz.live.scoring.Innings;
import com.krikbuzz.live.scoring.InningsRepository;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

import static com.krikbuzz.live.prediction.PredictionBucket.*;
import static org.springframework.http.HttpStatus.CONFLICT;

@Service
public class PredictionService {
    private final MatchRepository matches;
    private final MatchSessionRepository sessions;
    private final InningsRepository innings;
    private final PredictionRepository predictions;
    private final BallRepository balls;
    private final UserRepository users;

    public PredictionService(MatchRepository matches, MatchSessionRepository sessions, InningsRepository innings,
                             PredictionRepository predictions, BallRepository balls, UserRepository users) {
        this.matches = matches;
        this.sessions = sessions;
        this.innings = innings;
        this.predictions = predictions;
        this.balls = balls;
        this.users = users;
    }

    static Integer eligibleOver(Innings frame, int limit) {
        if (frame.getStatus() != PlayStatus.RUNNING) return null;
        int over = frame.getLegalBalls() / 6 + 1;
        if (frame.getDeliveriesInOver() > 0 || frame.getLegalBalls() % 6 != 0) over++;
        return over <= limit ? over : null;
    }

    private MatchSession latest(String id) {
        return sessions.findFirstByMatchIdOrderBySessionNumberDesc(id).orElse(null);
    }

    private Innings current(MatchSession session) {
        return innings.findBySessionIdOrderByInningsNumber(session.getId()).getLast();
    }

    @Transactional
    public Receipt submit(String id, long userId, Request request) {
        var match = matches.findByIdForUpdate(id).orElseThrow(PredictionException::missing);
        if (request.innings() < 1 || request.innings() > 2 || request.over() < 1
                || request.over() > match.getOversPerInnings()) throw PredictionException.invalid();
        var session = latest(id);
        if (session == null || session.getStatus() != PlayStatus.RUNNING) {
            throw new PredictionException(CONFLICT, "NO_ACTIVE_SESSION", "Wait for a running match.");
        }
        if (request.sessionId() != null && !request.sessionId().equals(session.getId())) {
            throw new PredictionException(CONFLICT, "STALE_SESSION", "Refresh the match before predicting.");
        }
        var frame = current(session);
        if (request.innings() != frame.getInningsNumber() || frame.getStatus() != PlayStatus.RUNNING) {
            throw new PredictionException(CONFLICT, "WRONG_INNINGS", "Select the active innings.");
        }
        var eligible = eligibleOver(frame, match.getOversPerInnings());
        if (eligible == null || request.over() < eligible) {
            throw new PredictionException(CONFLICT, "OVER_LOCKED", "This over has already started.");
        }
        if (request.over() > eligible) {
            throw new PredictionException(CONFLICT, "FUTURE_OVER", "Only the next unstarted over is available.");
        }
        if (predictions.existsByUserIdAndInningsIdAndOverNumber(userId, frame.getId(), eligible)) {
            throw PredictionException.duplicate();
        }
        var prediction = new Prediction();
        prediction.setInnings(frame);
        prediction.setUser(users.findById(userId).orElseThrow(() ->
                new PredictionException(HttpStatus.UNAUTHORIZED, "AUTH_REQUIRED", "Sign in again.")));
        prediction.setOverNumber(eligible);
        prediction.setBucket(request.bucket());
        try {
            predictions.saveAndFlush(prediction);
        } catch (DataIntegrityViolationException error) {
            if (error.getMostSpecificCause() instanceof java.sql.SQLException sql && "23505".equals(sql.getSQLState())) {
                throw PredictionException.duplicate();
            }
            throw error;
        }
        return new Receipt(prediction.getId(), id, session.getId(), request.innings(), eligible,
                request.bucket().label(), null, Status.PENDING);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Personal personal(String id, long userId) {
        var match = matches.findById(id).orElseThrow(PredictionException::missing);
        var session = latest(id);
        if (session == null) return new Personal(id, null, null, null, false, null, 0, List.of());
        var frame = current(session);
        Integer eligible = session.getStatus() == PlayStatus.RUNNING
                ? eligibleOver(frame, match.getOversPerInnings()) : null;
        var history = predictions.history(session.getId(), userId).stream().map(History::from).toList();
        var selected = history.stream().filter(h -> h.innings() == frame.getInningsNumber()
                && eligible != null && h.over() == eligible).findFirst().orElse(null);
        int total = history.stream().filter(h -> h.status() == Status.SCORED).mapToInt(History::pointsEarned).sum();
        return new Personal(id, session.getId(), frame.getInningsNumber(), eligible,
                eligible != null && selected == null, selected, total, history);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Leaderboard leaderboard(String id) {
        if (!matches.existsById(id)) throw PredictionException.missing();
        var session = latest(id);
        return session == null ? new Leaderboard(id, null, List.of()) : standings(id, session.getId());
    }

    private Leaderboard standings(String id, long sessionId) {
        var rows = predictions.standings(sessionId);
        var entries = IntStream.range(0, rows.size()).mapToObj(i -> {
            var row = rows.get(i);
            return new Entry(i + 1, row.getUserId(), row.getName(), row.getPoints(),
                    row.getCorrectPredictions(), row.getTotalPredictions());
        }).toList();
        return new Leaderboard(id, sessionId, entries);
    }

    // Called while holding the simulator's match lock, including on a partial final over.
    @Transactional(propagation = Propagation.MANDATORY)
    public LeaderboardChanged settle(Innings frame, int over, boolean finished) {
        long inningsId = frame.getId();
        var total = balls.runsInOver(inningsId, over);
        if (total == null) throw new IllegalStateException("Cannot settle an unstarted over");
        var actual = fromRuns(Math.toIntExact(total));
        var now = Instant.now();
        int changed = predictions.score(inningsId, over, ZERO_TO_FIVE.pointsAgainst(actual),
                SIX_TO_TEN.pointsAgainst(actual), ELEVEN_PLUS.pointsAgainst(actual), now);
        if (finished) changed += predictions.voidFuture(inningsId, over, now);
        if (changed == 0) return null;
        var match = frame.getMatch();
        return new LeaderboardChanged(match.getLastSeq(), standings(match.getId(), frame.getSession().getId()));
    }
}
