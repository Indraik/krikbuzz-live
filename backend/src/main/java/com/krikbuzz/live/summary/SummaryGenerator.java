package com.krikbuzz.live.summary;

import com.krikbuzz.live.ai.AiProviderRouter;
import com.krikbuzz.live.commentary.ContentSource;
import com.krikbuzz.live.scoring.ScorecardService.*;
import java.util.*;
import org.springframework.stereotype.Component;
import static com.krikbuzz.live.ai.StructuredOutput.*;

@Component
public class SummaryGenerator {
    public record Recap(String matchId, long sessionId, int innings, String summary,
                        List<String> highlights, ContentSource source) {}
    private final AiProviderRouter router;
    public SummaryGenerator(AiProviderRouter router) { this.router = router; }

    public static String score(InningsCard card) {
        return card.battingTeam().name() + " scored " + card.runs() + "/" + card.wickets()
                + " in " + card.overs() + " overs.";
    }

    public static String top(InningsCard card) {
        return card.batting().stream().max(Comparator.comparingInt(Batting::runs))
                .map(b -> b.player().name() + " tops the scorecard with " + b.runs() + " off " + b.balls() + (b.balls() == 1 ? " ball." : " balls."))
                .orElse("No batter has faced a delivery.");
    }

    public static String best(InningsCard card) {
        return card.bowling().stream().filter(b -> b.wickets() > 0)
                .max(Comparator.comparingInt(Bowling::wickets).thenComparingInt(b -> -b.runs()))
                .map(b -> b.player().name() + " took " + b.wickets() + " for " + b.runs() + ".")
                .orElse("No wickets fell.");
    }

    public Recap create(Snapshot facts, int number, boolean live) {
        var card = facts.card().innings().stream().filter(i -> i.innings() == number).findFirst().orElseThrow();
        var leads = List.of(score(card), card.battingTeam().name() + " finished on " + card.runs()
                + " for " + card.wickets() + " after " + card.overs() + " overs.");
        var highlights = new ArrayList<>(List.of(top(card), best(card),
                card.batting().stream().mapToInt(Batting::fours).sum() + " fours and "
                + card.batting().stream().mapToInt(Batting::sixes).sum() + " sixes.",
                "Extras contributed " + card.extras() + " runs."));
        var overs = new TreeMap<Integer, Integer>();
        for (var b : facts.deliveries()) {
            if (b.innings() == number && b.over() <= card.legalBalls() / 6)
                overs.merge(b.over(), b.runs() + b.extras(), Integer::sum);
        }
        overs.entrySet().stream().max(Map.Entry.comparingByValue()).ifPresent(e ->
                highlights.add("Over " + e.getKey() + " yielded " + e.getValue() + " runs."));
        String match = facts.card().match().id();
        long session = facts.card().match().sessionId();
        if (live) {
            var generated = router.generate(AiProviderRouter.Feature.SUMMARY, """
                    Compose a cricket recap by selecting one summary and the three most informative distinct
                    highlights in editorial order. Copy only supplied sentences verbatim. Return JSON
                    {"summary":"...","highlights":["...","...","..."]}.
                    """, JSON.writeValueAsString(Map.of("summary", leads, "highlights", highlights)), output -> {
                var node = object(output, 2);
                var array = node.path("highlights");
                if (!array.isArray() || array.size() != 3) throw new IllegalArgumentException();
                var selected = new LinkedHashSet<String>();
                array.forEach(item -> selected.add(choice(item, highlights)));
                if (selected.size() != 3) throw new IllegalArgumentException();
                return new Recap(match, session, number, choice(node.path("summary"), leads),
                        List.copyOf(selected), ContentSource.GENERATED);
            });
            if (generated.isPresent()) return generated.get();
        }
        return new Recap(match, session, number, leads.getFirst(), List.copyOf(highlights.subList(0, 3)),
                ContentSource.FALLBACK);
    }
}
