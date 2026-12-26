package com.krikbuzz.live.ai;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.LongAdder;
import java.util.function.BiPredicate;
import java.util.function.Function;
import org.springframework.web.client.RestClientResponseException;

/** One attempt per provider. Separate worker capacity and rolling budgets protect interactive traffic. */
public class AiProviderRouter implements AutoCloseable {
    public enum Feature { CHAT, ASK, BACKGROUND, SUMMARY }
    private final List<Budget> providers = new ArrayList<>();
    private final int timeoutMs;
    private final BiPredicate<AiClient, Feature> daily;
    private final EnumMap<Feature, ExecutorService> workers = new EnumMap<>(Feature.class);
    private final Map<String, LongAdder> counts = new ConcurrentHashMap<>();

    public AiProviderRouter(List<AiClient> clients, int timeoutMs) {
        this(clients, timeoutMs, 30, 15, 8, 4, 2);
    }

    public AiProviderRouter(List<AiClient> clients, int timeoutMs, int groq, int gemini, int chat, int ask, int background) {
        this(clients, timeoutMs, groq, gemini, chat, ask, background, (client, feature) -> true);
    }

    AiProviderRouter(List<AiClient> clients, int timeoutMs, int groq, int gemini, int chat, int ask, int background,
                     BiPredicate<AiClient, Feature> daily) {
        this.daily = daily;
        this.timeoutMs = timeoutMs;
        for (var client : clients) providers.add(new Budget(client, client instanceof GeminiAiClient ? gemini : groq));
        pool(Feature.CHAT, chat);
        pool(Feature.ASK, ask);
        pool(Feature.BACKGROUND, background);
        workers.put(Feature.SUMMARY, workers.get(Feature.BACKGROUND));
        for (Feature feature : Feature.values()) counts.put("successful_" + feature.name(), new LongAdder());
        for (String key : List.of("GENERATED", "CACHED_AI", "FALLBACK", "successful", "timeouts",
                "rateLimited", "refused", "budgetSkipped", "workerFailures")) counts.put(key, new LongAdder());
    }

    private void pool(Feature feature, int size) {
        if (size < 1 || size > 32) throw new IllegalArgumentException("Invalid AI concurrency");
        workers.put(feature, new ThreadPoolExecutor(0, size, 30, TimeUnit.SECONDS,
                new SynchronousQueue<>(), Thread.ofPlatform().daemon().name("ai-" + feature, 0).factory()));
    }

    public void count(String key) { counts.get(key).increment(); }

    public Map<String, Long> counters() {
        var result = new TreeMap<String, Long>();
        counts.forEach((key, value) -> result.put(key, value.sum()));
        return result;
    }

    private static final class Budget {
        final AiClient client;
        final int rpm;
        final ArrayDeque<Instant> requests = new ArrayDeque<>();
        Instant resume = Instant.MIN;

        Budget(AiClient client, int rpm) {
            if (rpm < 0 || rpm > 100000) throw new IllegalArgumentException("Invalid AI request budget");
            this.client = client;
            this.rpm = rpm;
        }

        synchronized boolean admit(Feature feature, BiPredicate<AiClient, Feature> daily) {
            Instant now = Instant.now();
            while (!requests.isEmpty() && !requests.peek().isAfter(now.minusSeconds(60))) requests.remove();
            int limit = switch (feature) {
                case BACKGROUND -> rpm / 2 - (rpm >= 4 ? 1 : 0);
                case SUMMARY -> rpm / 2;
                case ASK -> rpm - rpm / 4;
                case CHAT -> rpm;
            };
            if (now.isBefore(resume) || requests.size() >= limit) return false;
            if (!daily.test(client, feature)) return false;
            requests.add(Instant.now());
            return true;
        }

        synchronized void pause(String retry) {
            Instant now = Instant.now();
            Instant until = now.plusSeconds(60);
            if (retry != null) {
                try {
                    until = retry.matches("[0-9]+") ? now.plusSeconds(Long.parseLong(retry))
                            : ZonedDateTime.parse(retry, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
                } catch (RuntimeException invalidHeader) { /* default cooldown */ }
            }
            if (until.isBefore(now.plusSeconds(1))) until = now.plusSeconds(1);
            if (until.isAfter(resume)) resume = until;
        }
    }

    public <T> Optional<T> generate(String policy, String data, Function<String, T> validate) {
        return generate(Feature.CHAT, policy, data, validate);
    }

    public <T> Optional<T> generate(Feature feature, String policy, String data, Function<String, T> validate) {
        for (var provider : providers) {
            Future<T> result;
            try {
                result = workers.get(feature).submit(() -> {
                    if (!provider.admit(feature, daily)) {
                        count("budgetSkipped");
                        return null;
                    }
                    return validate.apply(provider.client.generate(policy, data));
                });
            } catch (RejectedExecutionException busy) {
                return Optional.empty();
            }
            try {
                T value = result.get(timeoutMs, TimeUnit.MILLISECONDS);
                if (value != null) {
                    count("successful");
                    count("successful_" + feature.name());
                    return Optional.of(value);
                }
            } catch (TimeoutException timeout) {
                count("timeouts");
                result.cancel(true);
            } catch (InterruptedException interrupted) {
                result.cancel(true);
                Thread.currentThread().interrupt();
                return Optional.empty();
            } catch (ExecutionException failed) {
                Throwable cause = failed.getCause();
                if (cause instanceof RestClientResponseException error && error.getStatusCode().value() == 429) {
                    count("rateLimited");
                    var headers = error.getResponseHeaders();
                    provider.pause(headers == null ? null : headers.getFirst("Retry-After"));
                }
                while (cause.getCause() != null) cause = cause.getCause();
                if (cause instanceof java.net.http.HttpTimeoutException || cause instanceof java.net.SocketTimeoutException)
                    count("timeouts");
                // Never log errors containing headers, prompts or response bodies.
            }
        }
        return Optional.empty();
    }

    @Override
    public void close() { workers.values().forEach(ExecutorService::shutdownNow); }
}
