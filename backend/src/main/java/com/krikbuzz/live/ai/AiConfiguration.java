package com.krikbuzz.live.ai;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;

@Configuration
class AiConfiguration {
    @Bean
    AiProviderRouter aiProviders(@Value("${GROQ_MODEL:openai/gpt-oss-20b}") String groq,
                                 @Value("${GEMINI_MODEL:gemini-3.6-flash}") String gemini,
                                 @Value("${AI_TIMEOUT_MS:4000}") int timeout) {
        if (timeout < 1 || timeout > 15000) throw new IllegalArgumentException("Invalid AI_TIMEOUT_MS");
        var duration = Duration.ofMillis(timeout);
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(duration).build());
        factory.setReadTimeout(duration);
        var providers = new ArrayList<AiClient>();
        add(providers, factory, "GROQ_API_KEY", groq, true);
        add(providers, factory, "GEMINI_API_KEY", gemini, false);
        return new AiProviderRouter(providers, timeout);
    }

    private void add(List<AiClient> clients, JdkClientHttpRequestFactory factory, String variable,
                     String model, boolean groq) {
        String key = System.getenv(variable);
        if (key == null || key.isBlank() || !model.matches("[a-zA-Z0-9._/-]+")) return;
        var builder = RestClient.builder().requestFactory(factory);
        if (groq) {
            clients.add(new GroqAiClient(builder.baseUrl("https://api.groq.com/openai/v1")
                    .defaultHeader("Authorization", "Bearer " + key).build(), model));
        } else {
            clients.add(new GeminiAiClient(builder.baseUrl("https://generativelanguage.googleapis.com/v1beta")
                    .defaultHeader("x-goog-api-key", key).build(), model));
        }
    }
}
