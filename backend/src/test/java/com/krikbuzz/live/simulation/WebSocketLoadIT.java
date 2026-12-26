package com.krikbuzz.live.simulation;

import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** Opt-in test with Node 22 and an isolated database. HTTP, WebSocket and Node share the host clock. */
class WebSocketLoadIT {
    @Test
    void liveFanOutAndReconnect() throws Exception {
        try (var app = ChatIT.start(true)) {
            String base = "http://127.0.0.1:" + app.getEnvironment().getRequiredProperty("local.server.port");
            runNode(base, "--predict");
            runNode(base, "--reconnect");
        }
    }

    private void runNode(String base, String mode) throws InterruptedException, IOException {
        var process = new ProcessBuilder("node", "../tests/load/websocket.mjs", base, mode, "--chat", "--coverage")
                .redirectErrorStream(true).start();
        try {
            assertTrue(process.waitFor(180, TimeUnit.SECONDS), "Node test timed out");
            process.inputReader().lines().forEach(System.out::println);
            assertEquals(0, process.exitValue());
        } finally {
            if (process.isAlive()) process.destroyForcibly();
        }
    }
}
