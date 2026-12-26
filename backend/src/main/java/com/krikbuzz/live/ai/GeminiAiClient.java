package com.krikbuzz.live.ai;

import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

record GeminiAiClient(RestClient http, String model) implements AiClient {
    public String generate(String instruction, String data) {
        var body = Map.of("systemInstruction", Map.of("parts", List.of(Map.of("text", instruction))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", data)))),
                "generationConfig", Map.of("responseMimeType", "application/json"));
        var candidates = http.post().uri("/models/{model}:generateContent", model)
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class).path("candidates");
        var candidate = candidates.path(0);
        var parts = candidate.path("content").path("parts");
        var text = parts.path(0).path("text");
        if (candidates.size() != 1 || !"STOP".equals(candidate.path("finishReason").asString(""))
                || parts.size() != 1 || !text.isString()) throw new IllegalArgumentException();
        return text.asString();
    }
}
