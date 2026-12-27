package com.krikbuzz.live.config;

import com.krikbuzz.live.common.exception.ApiError;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpResponse;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.DefaultCorsProcessor;
import org.springframework.web.filter.CorsFilter;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.POST;

@Configuration
@EnableWebSecurity
@Import(JwtConfig.class)
public class SecurityConfig {
    @Bean
    BCryptPasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    private CorsFilter corsFilter(String origins) {
        var cors = new CorsConfiguration();
        var allowed = Arrays.stream(origins.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList();
        if (allowed.contains("*")) {
            throw new IllegalStateException("CORS_ALLOWED_ORIGINS must list explicit origins");
        }
        cors.setAllowedOrigins(allowed);
        cors.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cors.setExposedHeaders(List.of("Retry-After"));
        cors.setAllowCredentials(false);
        var filter = new CorsFilter(request -> cors);
        filter.setCorsProcessor(new DefaultCorsProcessor() {
            @Override
            protected void rejectRequest(ServerHttpResponse response) throws IOException {
                ApiError.write(response, HttpStatus.FORBIDDEN);
            }
        });
        return filter;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http,
            @Value("${krikbuzz.cors-origins:http://localhost:5173}") String origins) {
        var roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("role");
        roles.setAuthorityPrefix("ROLE_");
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(roles);

        AuthenticationEntryPoint unauthorized = (req, res, ex) -> {
            var response = new ServletServerHttpResponse(res);
            if (req.getRequestURI().matches(".*/matches/[^/]+/predictions(/me)?")) {
                ApiError.write(response, HttpStatus.UNAUTHORIZED, java.util.Map.of(
                        "status", 401, "code", "AUTH_REQUIRED", "message", "Sign in to access predictions."));
            } else {
                ApiError.write(response, HttpStatus.UNAUTHORIZED);
            }
        };
        AccessDeniedHandler forbidden = (req, res, ex) ->
                ApiError.write(new ServletServerHttpResponse(res), HttpStatus.FORBIDDEN);
        return http
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .formLogin(form -> form.disable())
            .httpBasic(basic -> basic.disable())
            .addFilterAt(corsFilter(origins), CorsFilter.class)
            .authorizeHttpRequests(rules -> rules
                .requestMatchers(GET, "/api/notifications/vapid-public-key", "/api/health", "/api/matches", "/api/matches/*/balls",
                        "/api/matches/*/scorecard", "/api/matches/*/leaderboard", "/api/matches/*/chat",
                        "/api/matches/*/commentary", "/api/matches/*/innings/*/summary", "/ws").permitAll()
                .requestMatchers(POST, "/api/auth/signup", "/api/auth/login").permitAll()
                .requestMatchers(GET, "/api/ai/diagnostics").hasRole("ADMIN")
                .requestMatchers(POST, "/api/matches/*/notifications/subscribe",
                        "/api/matches/*/notifications/unsubscribe").hasAnyRole("FAN", "ADMIN")
                .requestMatchers(POST, "/api/matches/*/simulate").hasRole("ADMIN")
                .requestMatchers(GET, "/api/auth/me", "/api/matches/*/predictions/me").authenticated()
                .requestMatchers(POST, "/api/matches/*/predictions", "/api/matches/*/chat",
                        "/api/matches/*/ask").authenticated()
                .anyRequest().authenticated())
            .exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized).accessDeniedHandler(forbidden))
            .oauth2ResourceServer(server -> server
                .authenticationEntryPoint(unauthorized).accessDeniedHandler(forbidden)
                .jwt(jwt -> jwt.jwtAuthenticationConverter(converter)))
            .build();
    }
}
