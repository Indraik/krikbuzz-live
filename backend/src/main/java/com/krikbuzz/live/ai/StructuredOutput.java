package com.krikbuzz.live.ai;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.JsonNode;

public final class StructuredOutput {
    private StructuredOutput() {}
    public static final JsonMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    public static JsonNode object(String response, int fields) {
        var node = JSON.readTree(response);
        if (!node.isObject() || node.size() != fields) throw new IllegalArgumentException();
        return node;
    }

    public static String choice(JsonNode value, java.util.Collection<String> allowed) {
        if (!value.isString() || !allowed.contains(value.asString())) throw new IllegalArgumentException();
        return value.asString();
    }
}
