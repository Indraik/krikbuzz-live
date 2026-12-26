package com.krikbuzz.live.question;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
public class MatchQuestionController {
    private final MatchQuestionService service;
    public MatchQuestionController(MatchQuestionService service) { this.service = service; }
    public record Answer(String answer) {}

    @PostMapping("/api/matches/{id}/ask")
    public Answer ask(@PathVariable String id, @RequestBody JsonNode body) {
        var node = body.path("question");
        if (!body.isObject() || body.size() != 1 || !node.isString() || node.asString().isBlank()
                || node.asString().length() > 500 || node.asString().codePoints().anyMatch(Character::isISOControl))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return new Answer(service.ask(id, node.asString()));
    }
}
