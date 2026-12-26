package com.krikbuzz.live.commentary;

import com.krikbuzz.live.commentary.CommentaryGenerator.*;
import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.match.*;
import com.krikbuzz.live.scoring.*;
import com.krikbuzz.live.summary.*;
import com.krikbuzz.live.summary.SummaryGenerator.Recap;
import java.util.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class CoverageStore {
    private final java.time.Instant startup = java.time.Instant.now();
    private final BallRepository balls;
    private final InningsRepository innings;
    private final CommentaryRepository lines;
    private final InningsSummaryRepository summaries;
    private final MatchSessionRepository sessions;
    private final MatchRepository matches;

    public CoverageStore(BallRepository balls, InningsRepository innings, CommentaryRepository lines,
            InningsSummaryRepository summaries, MatchSessionRepository sessions, MatchRepository matches) {
        this.balls = balls;
        this.innings = innings;
        this.lines = lines;
        this.summaries = summaries;
        this.sessions = sessions;
        this.matches = matches;
    }

    public record Frame(long id, String match, long session, int number, long after) {}
    public record History(String matchId, List<Line> commentaries) {}

    public History history(String match, long since, int limit) {
        if (since < 0 || limit < 1 || limit > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (!matches.existsById(match)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return new History(match, lines.findByBallMatchIdAndBallSeqGreaterThanOrderByBallSeqAsc(
                match, since, PageRequest.of(0, limit)).stream().map(row -> new Line(row.getBall().getSeq(),
                row.getBall().getInnings().getSession().getId(), row.getCommentaryText(), row.getSource())).toList());
    }

    public Recap summary(String match, int number, Long sessionId) {
        if (number < 1 || number > 2 || (sessionId != null && sessionId < 1))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        long session = sessionId != null ? sessionId : sessions.findFirstByMatchIdOrderBySessionNumberDesc(match)
                .orElseThrow(CoverageStore::missing).getId();
        var frame = innings.findBySessionIdAndInningsNumber(session, number)
                .filter(i -> i.getMatch().getId().equals(match)).orElseThrow(CoverageStore::missing);
        var row = summaries.findByInningsId(frame.getId()).orElseThrow(CoverageStore::missing);
        return new Recap(match, session, number, row.getSummaryText(),
                List.of(row.getHighlightOne(), row.getHighlightTwo(), row.getHighlightThree()), row.getSource());
    }

    private static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND); }

    // Give live events priority over periodic repair, including the commit-to-publication gap.
    private java.time.Instant repairThrough() {
        var cutoff = java.time.Instant.now().minusSeconds(30);
        return cutoff.isBefore(startup) ? startup : cutoff;
    }

    public List<Delivery> pending(List<BallCommittedEvent> events) {
        var rows = events.isEmpty() ? balls.findAllById(lines.missing(repairThrough())) : events.stream()
                .map(e -> balls.findByMatchIdAndSeq(e.matchId(), e.seq()).orElseThrow()).distinct().toList();
        var result = new ArrayList<Delivery>();
        for (var b : rows) {
            if (lines.findByBallId(b.getId()).isPresent()) continue;
            var event = BallCommittedEvent.from(b);
            result.add(new Delivery(b.getId(), event, balls.freeHit(event.matchId(), b.getInnings().getId(), event.seq())));
        }
        return result;
    }

    public List<Frame> finished(BallCommittedEvent event) {
        var rows = event == null ? innings.findAllById(summaries.missing(repairThrough()))
                : innings.findBySessionIdAndInningsNumber(event.sessionId(), event.innings()).stream().toList();
        return rows.stream().filter(i -> i.getStatus() == PlayStatus.COMPLETED && summaries.findByInningsId(i.getId()).isEmpty())
                .map(i -> new Frame(i.getId(), i.getMatch().getId(), i.getSession().getId(), i.getInningsNumber(),
                        event == null ? 0 : event.seq())).toList();
    }

    @Transactional
    public void save(Map<Long, Line> batch) {
        batch.forEach((id, line) -> {
            var row = new Commentary();
            row.setBall(balls.getReferenceById(id));
            row.setCommentaryText(line.text());
            row.setSource(line.source());
            lines.save(row);
        });
    }

    @Transactional
    public void save(long id, Recap recap) {
        var row = new InningsSummary();
        row.setInnings(innings.getReferenceById(id));
        row.setSummaryText(recap.summary());
        row.setHighlightOne(recap.highlights().get(0));
        row.setHighlightTwo(recap.highlights().get(1));
        row.setHighlightThree(recap.highlights().get(2));
        row.setSource(recap.source());
        summaries.save(row);
    }
}
