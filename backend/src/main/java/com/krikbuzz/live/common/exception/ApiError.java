package com.krikbuzz.live.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.ServerHttpResponse;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;

public record ApiError(int status, String message) {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    public static ApiError of(HttpStatus status) {
        String message = switch (status) {
            case BAD_REQUEST -> "Invalid request";
            case UNAUTHORIZED -> "Invalid credentials";
            case FORBIDDEN -> "Access denied";
            case NOT_FOUND -> "Resource not found";
            case CONFLICT -> "Email already registered";
            default -> status.getReasonPhrase();
        };
        return new ApiError(status.value(), message);
    }

    public static void write(ServerHttpResponse response, HttpStatus status) throws IOException {
        write(response, status, of(status));
    }

    public static void write(ServerHttpResponse response, HttpStatus status, Object body) throws IOException {
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        if (status == HttpStatus.UNAUTHORIZED) {
            response.getHeaders().set("WWW-Authenticate", "Bearer");
        }
        JSON.writeValue(response.getBody(), body);
    }
}
