package com.krikbuzz.live.prediction;

import com.krikbuzz.live.prediction.PredictionDtos.*;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/matches/{id}")
public class PredictionController {
    private static final Set<String> FIELDS = Set.of("innings", "over", "bucket", "sessionId");
    private final PredictionService predictions;

    public PredictionController(PredictionService predictions) {
        this.predictions = predictions;
    }

    @PostMapping("/predictions")
    @ResponseStatus(HttpStatus.CREATED)
    public Receipt submit(@PathVariable String id, @AuthenticationPrincipal Jwt jwt, @RequestBody JsonNode body) {
        return predictions.submit(id, Long.parseLong(jwt.getSubject()), parse(body));
    }

    // Reject extra fields and numeric coercion (for example 1.5 silently becoming over 1).
    private Request parse(JsonNode body) {
        if (!body.isObject() || !FIELDS.containsAll(body.propertyNames())) throw PredictionException.invalid();
        var innings = body.path("innings");
        var over = body.path("over");
        var session = body.get("sessionId");
        if (!innings.isIntegralNumber() || !innings.canConvertToInt()
                || !over.isIntegralNumber() || !over.canConvertToInt() || !body.path("bucket").isString()
                || (session != null && (!session.isIntegralNumber() || !session.canConvertToLong() || session.asLong() <= 0))) {
            throw PredictionException.invalid();
        }
        try {
            return new Request(innings.asInt(), over.asInt(), PredictionBucket.parse(body.get("bucket").asString()),
                    session == null ? null : session.asLong());
        } catch (IllegalArgumentException invalidLabel) {
            throw PredictionException.invalid();
        }
    }

    @GetMapping("/predictions/me")
    public Personal personal(@PathVariable String id, @AuthenticationPrincipal Jwt jwt) {
        return predictions.personal(id, Long.parseLong(jwt.getSubject()));
    }

    @GetMapping("/leaderboard")
    public Leaderboard leaderboard(@PathVariable String id) {
        return predictions.leaderboard(id);
    }

    public record ErrorResponse(int status, String code, String message) {}

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorResponse> malformed() {
        return error(PredictionException.invalid());
    }

    @ExceptionHandler(PredictionException.class)
    ResponseEntity<ErrorResponse> error(PredictionException problem) {
        return ResponseEntity.status(problem.status)
                .body(new ErrorResponse(problem.status.value(), problem.code, problem.getMessage()));
    }
}
