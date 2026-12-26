package com.krikbuzz.live.ai;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import org.junit.jupiter.api.Test;
import org.springframework.http.*;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.junit.jupiter.api.Assertions.*;

class AiProviderTest {
    @Test void quotaFallsBackUsingSeparateSystemAndUserMessages() {
        var builder = RestClient.builder().baseUrl("https://mock.invalid");
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = builder.build();
        server.expect(requestTo("https://mock.invalid/chat/completions"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().json("""
                        {"messages":[{"role":"system","content":"rules"},{"role":"user","content":"data"}],
                         "response_format":{"type":"json_object"}}
                        """))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        server.expect(requestTo("https://mock.invalid/models/test:generateContent"))
                .andExpect(content().json("""
                        {"systemInstruction":{"parts":[{"text":"rules"}]},
                         "contents":[{"parts":[{"text":"data"}],"role":"user"}],
                         "generationConfig":{"responseMimeType":"application/json"}}
                        """))
                .andRespond(withSuccess("""
                        {"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":"{}"}]}}]}
                        """, MediaType.APPLICATION_JSON));
        try (var router = new AiProviderRouter(List.of(new GroqAiClient(client, "test"),
                new GeminiAiClient(client, "test")), 5000)) {
            assertEquals("{}", router.generate("rules", "data", s -> s).orElseThrow());
            server.verify();
        }
    }

    @Test void primarySuccessSkipsFallback() {
        var builder = RestClient.builder().baseUrl("https://mock.invalid");
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://mock.invalid/chat/completions")).andRespond(withSuccess("""
                {"choices":[{"finish_reason":"stop","message":{"content":"{}"}}]}
                """, MediaType.APPLICATION_JSON));
        try (var router = new AiProviderRouter(List.of(new GroqAiClient(builder.build(), "test")), 5000)) {
            assertEquals("{}", router.generate("rules", "data", s -> s).orElseThrow());
            server.verify();
        }
    }

    @Test void truncatedPrimaryAndUnavailableSecondaryCannotApprove() {
        var builder = RestClient.builder().baseUrl("https://mock.invalid");
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = builder.build();
        server.expect(requestTo("https://mock.invalid/chat/completions")).andRespond(withSuccess("""
                {"choices":[{"finish_reason":"length","message":{"content":"{}"}}]}
                """, MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://mock.invalid/models/test:generateContent"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        try (var router = new AiProviderRouter(List.of(new GroqAiClient(client, "test"),
                new GeminiAiClient(client, "test")), 5000)) {
            assertTrue(router.generate("rules", "data", s -> s).isEmpty());
            server.verify();
        }
    }

    @Test void deadlineCancelsHungProviderAndTriesSecondary() {
        AiClient hung = (policy, data) -> {
            try {
                new CountDownLatch(1).await();
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
            }
            return "late";
        };
        try (var router = new AiProviderRouter(List.of(hung, (policy, data) -> "second"), 300)) {
            assertEquals("second", router.generate("policy", "input", s -> s).orElseThrow());
        }
    }
}
