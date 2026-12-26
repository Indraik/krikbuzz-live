package com.krikbuzz.live.chat;

import com.krikbuzz.live.chat.ChatDtos.*;
import com.krikbuzz.live.common.exception.ApiError;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;

@RestController
@RequestMapping("/api/matches/{id}/chat")
public class ChatController {
    private final ChatService service;
    private final ChatRateLimiter limiter;

    public ChatController(ChatService service, ChatRateLimiter limiter) {
        this.service = service;
        this.limiter = limiter;
    }

    private record Limited(int status, String message, int retryAfterSeconds) {}

    @PostMapping
    public ResponseEntity<?> post(@PathVariable String id, @AuthenticationPrincipal Jwt jwt,
                                  HttpServletRequest request) throws IOException {
        long userId = Long.parseLong(jwt.getSubject());
        if (id.length() > 64) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int retry = limiter.acquire(userId, id);
        if (retry > 0) {
            return ResponseEntity.status(429).header(HttpHeaders.RETRY_AFTER, Integer.toString(retry))
                    .body(new Limited(429, "Too many requests", retry));
        }
        return ResponseEntity.status(201).body(service.submit(id, userId, readText(request)));
    }

    // Charge malformed attempts too. Bound input before parsing, including escaped surrogate pairs.
    private String readText(HttpServletRequest request) throws IOException {
        try {
            if (request.getContentType() != null && MediaType.APPLICATION_JSON.includes(MediaType.parseMediaType(request.getContentType()))) {
                byte[] body = request.getInputStream().readNBytes(8193);
                if (body.length <= 8192) {
                    var node = ChatModerationService.STRICT.readTree(body);
                    if (node != null && node.isObject() && node.size() == 1 && node.path("text").isString()) {
                        return node.get("text").asString();
                    }
                }
            }
        } catch (JacksonException | IllegalArgumentException invalid) {
            // Discard parsing details.
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }

    @GetMapping
    public History history(@PathVariable String id, @RequestParam(defaultValue = "50") int limit,
                           @RequestParam(required = false) Long before) {
        return service.history(id, limit, before);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ApiError> failure(ResponseStatusException error) {
        var status = HttpStatus.valueOf(error.getStatusCode().value());
        var body = switch (status) {
            case UNPROCESSABLE_CONTENT -> new ApiError(422, "Message rejected by moderation");
            case SERVICE_UNAVAILABLE -> new ApiError(503, "Moderation temporarily unavailable");
            default -> ApiError.of(status);
        };
        return ResponseEntity.status(status).body(body);
    }
}
