package com.krikbuzz.live.question;

import com.krikbuzz.live.ai.AiProviderRouter;
import com.krikbuzz.live.event.BallCommittedEvent;
import com.krikbuzz.live.match.PlayStatus;
import com.krikbuzz.live.scoring.ScorecardService.*;
import com.krikbuzz.live.summary.SummaryGenerator;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class MatchQuestionService {
    static final String REFUSAL = "I can only answer questions supported by the recorded match data.";
    private final MatchFactsService facts;
    private final QuestionIntentResolver resolver;
    private final AiProviderRouter router;

    public MatchQuestionService(MatchFactsService facts, QuestionIntentResolver resolver,
                                AiProviderRouter router) {
        this.facts = facts;
        this.resolver = resolver;
        this.router = router;
    }

    public String ask(String id, String question) {
        var data = facts.read(id);
        var snapshot = data.snapshot();
        var card = snapshot.card();
        var request = resolver.resolve(question, data.roster(), card.match().teamA(), card.match().teamB());
        if (request == null) return refuse();
        int scope = request.innings() == 0 && request.battingTeam() == null
                ? card.match().innings() : request.innings();
        var frame = card.innings().stream().filter(i -> scope == 0 || i.innings() == scope)
                .filter(i -> request.battingTeam() == null || i.battingTeam().id() == request.battingTeam())
                .findFirst().orElse(null);
        if (frame == null) return request.battingTeam() == null ? "That innings has not started." : refuse();
        int n = frame.innings();
        var history = snapshot.deliveries().stream().filter(b -> b.innings() == n).toList();
        String answer = answer(request, card, frame, history);
        return answer == null ? refuse() : answer;
    }

    private String refuse() {
        router.count("refused");
        return REFUSAL;
    }

    static String answer(QuestionIntentResolver.Request request, Scorecard card, InningsCard i, List<BallCommittedEvent> balls) {
        Long id = request.player();
        var bat = i.batting().stream().filter(b -> Objects.equals(b.player().id(), id)).findFirst().orElse(null);
        var bowler = i.bowling().stream().filter(b -> Objects.equals(b.player().id(),
                id != null ? id : card.bowler() == null ? null : Long.valueOf(card.bowler().id()))).findFirst().orElse(null);
        boolean live = i.status() == PlayStatus.RUNNING;
        boolean chase = live && i.target() != null;
        return switch (request.intent()) {
            case SCORE -> SummaryGenerator.score(i);
            case BAT_TEAM -> "Batting team: " + i.battingTeam().name() + ".";
            case BOWL_TEAM -> "Bowling team: " + i.bowlingTeam().name() + ".";
            case TOP -> balls.isEmpty() ? null : SummaryGenerator.top(i);
            case RUNS, FACED -> bat == null ? null : bat.player().name() + " scored " + bat.runs()
                    + (bat.runs() == 1 ? " run from " : " runs from ") + bat.balls()
                    + (bat.balls() == 1 ? " ball." : " balls.");
            case BATTERS -> live ? card.striker().name() + " is on strike with " + card.nonStriker().name() + "." : null;
            case BOWLER -> live ? card.bowler().name() + " is bowling." : null;
            case BEST -> SummaryGenerator.best(i);
            case ECONOMY -> bowler == null || bowler.legalBalls() == 0 ? null
                    : bowler.player().name() + " conceded " + rate(bowler.economy()) + " runs per over.";
            case FOURS, SIXES, BOUNDARIES -> {
                if (id != null && bat == null) yield null;
                var batting = bat == null ? i.batting() : List.of(bat);
                int fours = batting.stream().mapToInt(Batting::fours).sum();
                int sixes = batting.stream().mapToInt(Batting::sixes).sum();
                String subject = (bat == null ? i.battingTeam().name() : bat.player().name()) + " hit ";
                yield subject + switch (request.intent()) {
                    case FOURS -> fours + (fours == 1 ? " four." : " fours.");
                    case SIXES -> sixes + (sixes == 1 ? " six." : " sixes.");
                    default -> (fours + sixes) + (fours + sixes == 1 ? " boundary." : " boundaries.");
                };
            }
            case WICKETS -> id == null ? i.wickets() + (i.wickets() == 1 ? " wicket fell." : " wickets fell.") : bowler == null ? null
                    : bowler.player().name() + " took " + bowler.wickets() + " wickets.";
            case RATE -> i.legalBalls() == 0 ? null : "Current run rate: " + rate(i.currentRunRate()) + ".";
            case REQUIRED -> i.requiredRunRate() == null ? null : "Required run rate: " + rate(i.requiredRunRate()) + ".";
            case BALLS_LEFT -> live ? i.remainingBalls() + " legal balls remaining." : null;
            case RUNS_LEFT -> chase ? i.remainingRuns() + " runs needed from " + i.remainingBalls() + " balls." : null;
            case TARGET -> i.target() == null ? null : "The target is " + i.target() + ".";
            case LAST -> balls.isEmpty() ? null : describe(balls.getLast());
            case SIX -> recent(balls, 6);
            case OVER -> overs(i, balls, 1);
            case THREE -> overs(i, balls, 3);
            case EXTRAS -> i.extras() + " extras.";
            case RECENT_WICKETS -> i.wickets() == 0 ? "No wickets fell."
                    : recent(balls.stream().filter(BallCommittedEvent::wicket).toList(), 3);
            case RESULT -> card.result() == null ? "There is no recorded result yet." : card.result();
            case SUMMARY -> SummaryGenerator.score(i) + (balls.isEmpty() ? "" :
                    " " + SummaryGenerator.top(i) + " " + SummaryGenerator.best(i));
        };
    }

    private static String rate(double value) { return String.format(Locale.ROOT, "%.2f", value); }

    private static String describe(BallCommittedEvent b) {
        return "#" + b.seq() + " " + b.bowler().name() + " to " + b.striker().name() + ", "
                + (b.wicket() ? "wicket" : b.runs() + " off the bat")
                + (b.extras() == 0 ? "" : " plus " + b.extras() + " " + b.extraType().name().toLowerCase(Locale.ROOT).replace('_', '-')) + ".";
    }

    private static String recent(List<BallCommittedEvent> balls, int count) {
        if (balls.isEmpty()) return null;
        return balls.stream().skip(Math.max(0, balls.size() - count)).map(MatchQuestionService::describe)
                .collect(Collectors.joining(" "));
    }

    private static String overs(InningsCard frame, List<BallCommittedEvent> balls, int count) {
        int end = frame.legalBalls() / 6;
        if (end < count) return end == 0 ? "No overs have been completed." : "Fewer than three overs have been completed.";
        var sums = new TreeMap<Integer, Integer>();
        for (var b : balls) {
            if (b.over() <= end && b.over() > end - count) sums.merge(b.over(), b.runs() + b.extras(), Integer::sum);
        }
        String detail = sums.entrySet().stream().map(e -> "Over " + e.getKey() + " yielded " + e.getValue() + " runs.")
                .collect(Collectors.joining(" "));
        return count == 1 ? detail : detail + " Total: " + sums.values().stream().mapToInt(v -> v).sum() + " runs.";
    }
}
