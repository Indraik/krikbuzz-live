package com.krikbuzz.live.ai;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.*;
import java.util.function.Function;

/** One attempt per configured provider. Invalid output also triggers fallback. */
public class AiProviderRouter implements AutoCloseable {
    private final List<AiClient> providers;
    private final int timeoutMs;
    private final ExecutorService workers = new ThreadPoolExecutor(0, 8, 30, TimeUnit.SECONDS,
            new SynchronousQueue<>(), Thread.ofPlatform().daemon().name("ai-", 0).factory());

    public AiProviderRouter(List<AiClient> providers, int timeoutMs) {
        this.providers = List.copyOf(providers);
        this.timeoutMs = timeoutMs;
    }

    public <T> Optional<T> generate(String instruction, String data, Function<String, T> validate) {
        for (var provider : providers) {
            Future<T> result;
            try {
                result = workers.submit(() -> validate.apply(provider.generate(instruction, data)));
            } catch (RejectedExecutionException busy) {
                return Optional.empty();
            }
            try {
                return Optional.of(result.get(timeoutMs, TimeUnit.MILLISECONDS));
            } catch (TimeoutException timeout) {
                result.cancel(true);
            } catch (InterruptedException interrupted) {
                result.cancel(true);
                Thread.currentThread().interrupt();
                return Optional.empty();
            } catch (ExecutionException failed) {
                // Provider errors may contain private input or headers. Never log their contents.
            }
        }
        return Optional.empty();
    }

    @Override
    public void close() {
        workers.shutdownNow();
    }
}
