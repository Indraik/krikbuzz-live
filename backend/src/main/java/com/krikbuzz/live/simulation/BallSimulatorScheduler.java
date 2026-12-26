package com.krikbuzz.live.simulation;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "simulator.enabled", havingValue = "true")
public class BallSimulatorScheduler {
    private final SimulationService service;

    public BallSimulatorScheduler(SimulationService service) {
        this.service = service;
    }

    @jakarta.annotation.PostConstruct
    void initialize() {
        service.prepareDemo();
    }

    // Poll the shared deadline more frequently than the delivery interval.
    @Scheduled(fixedDelay = 100)
    public void tick() {
        service.advance("demo", false);
    }
}
