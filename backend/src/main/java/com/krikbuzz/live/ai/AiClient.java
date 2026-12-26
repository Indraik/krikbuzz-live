package com.krikbuzz.live.ai;

/** A single JSON-mode completion. Keep instructions separate from untrusted data. */
public interface AiClient {
    String generate(String instruction, String data);
}
