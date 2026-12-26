package com.krikbuzz.live.ai;

import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

record GroqAiClient(RestClient http, String model) implements AiClient {
    public String generate(String instruction, String data) {
        var body = Map.of("model", model, "messages", List.of(
                Map.of("role", "system", "content", instruction),
                Map.of("role", "user", "content", data)),
                "response_format", Map.of("type", "json_object"));
        var choices = http.post().uri("/chat/completions").contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().body(JsonNode.class).path("choices");
        var choice = choices.path(0);
        var content = choice.path("message").path("content");
        if (choices.size() != 1 || !"stop".equals(choice.path("finish_reason").asString(""))
                || !content.isString()) throw new IllegalArgumentException();
        return content.asString();
    }
}
