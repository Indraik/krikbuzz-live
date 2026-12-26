package com.krikbuzz.live.commentary;

import com.krikbuzz.live.ai.AiProviderRouter;
import com.krikbuzz.live.event.BallCommittedEvent;
import java.util.*;
import org.springframework.stereotype.Component;
import static com.krikbuzz.live.ai.StructuredOutput.*;
import static com.krikbuzz.live.commentary.ContentSource.*;

@Component
public class CommentaryGenerator {
    public record Delivery(long id, BallCommittedEvent ball, boolean freeHit) {}
    public record Line(long ballSeq, long sessionId, String text, ContentSource source) {}
    private record PatternKey(int runs, int extras, String extra, boolean wicket, boolean freeHit) {}
    private final Map<PatternKey, String> cache = new LinkedHashMap<>();
    private final AiProviderRouter router;

    public CommentaryGenerator(AiProviderRouter router) { this.router = router; }

    // A constrained grammar allows linguistic variation without trusting generated names or numbers.
    static List<String> patterns(Delivery d) {
        var b = d.ball();
        String prefix = d.freeHit() ? "Free hit. " : "";
        if (b.wicket()) return List.of("WICKET! {bowler} dismisses {bat}.", "WICKET! {bat} falls to {bowler}.");
        if (b.extras() > 0) {
            String kind = switch (b.extraType()) {
                case NO_BALL -> "No-ball";
                case WIDE -> "Wide";
                case LEG_BYE -> "Leg bye";
                default -> "Bye";
            };
            String detail = b.extras() + (b.extras() == 1 ? " extra" : " extras")
                    + (b.runs() == 0 ? "." : " and " + b.runs() + " off the bat.");
            return List.of(prefix + kind + "! {bowler} to {bat}, " + detail,
                    prefix + "{bowler} to {bat}. " + kind + "! " + detail);
        }
        if (b.runs() == 0) return List.of(prefix + "{bowler} to {bat}, no run.",
                prefix + "Dot ball. {bat} takes nothing from {bowler}.");
        String runs = switch (b.runs()) {
            case 1 -> "a single";
            case 2 -> "two";
            case 3 -> "three";
            case 4 -> "four";
            case 6 -> "six";
            default -> b.runs() + " runs";
        };
        prefix += b.runs() == 4 ? "FOUR! " : b.runs() == 6 ? "SIX! " : "";
        return List.of(prefix + "{bat} takes " + runs + " from {bowler}.",
                prefix + "{bat} adds " + runs + " against {bowler}.",
                prefix + "{bowler} to {bat}, " + runs + ".");
    }

    public Map<Long, Line> render(List<Delivery> batch, boolean live) {
        var choices = new LinkedHashMap<String, List<String>>();
        for (var d : batch) choices.put(Long.toString(d.id()), patterns(d));
        Map<String, String> generated = live ? router.generate(AiProviderRouter.Feature.BACKGROUND, """
                Write one concise cricket commentary line per delivery using its exact permitted phrases.
                Vary rhythm across deliveries. Return a JSON object mapping each supplied ID to one of its
                strings verbatim, retaining placeholders. Never mix IDs or add fields.
                """, JSON.writeValueAsString(choices), output -> {
                    var node = object(output, choices.size());
                    Map<String, String> valid = new HashMap<>();
                    choices.forEach((id, options) -> valid.put(id, choice(node.path(id), options)));
                    return valid;
                }).orElse(Map.of()) : Map.of();
        var result = new LinkedHashMap<Long, Line>();
        for (var d : batch) {
            var b = d.ball();
            var key = new PatternKey(b.runs(), b.extras(), b.extraType().name(), b.wicket(), d.freeHit());
            String id = Long.toString(d.id());
            String pattern = generated.get(id);
            ContentSource source;
            if (pattern != null) {
                if (cache.size() >= 64) cache.remove(cache.keySet().iterator().next());
                cache.put(key, pattern);
                source = GENERATED;
            } else {
                pattern = cache.get(key);
                source = pattern == null ? FALLBACK : CACHED_AI;
                if (pattern == null) pattern = choices.get(id).getFirst();
            }
            String text = pattern.replace("{bat}", b.striker().name()).replace("{bowler}", b.bowler().name());
            result.put(d.id(), new Line(b.seq(), b.sessionId(), text, source));
        }
        return result;
    }
}
