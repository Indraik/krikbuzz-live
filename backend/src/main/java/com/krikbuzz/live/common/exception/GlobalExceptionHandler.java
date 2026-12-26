package com.krikbuzz.live.common.exception;

import jakarta.validation.ConstraintViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handle(Exception exception) {
        HttpStatus status = switch (exception) {
            case org.springframework.web.method.annotation.MethodArgumentTypeMismatchException ignored -> HttpStatus.BAD_REQUEST;
            case AuthenticationException ignored -> HttpStatus.UNAUTHORIZED;
            case AccessDeniedException ignored -> HttpStatus.FORBIDDEN;
            case HttpMessageNotReadableException ignored -> HttpStatus.BAD_REQUEST;
            case ConstraintViolationException ignored -> HttpStatus.BAD_REQUEST;
            case ErrorResponse error -> HttpStatus.valueOf(error.getStatusCode().value());
            default -> HttpStatus.INTERNAL_SERVER_ERROR;
        };
        return ResponseEntity.status(status).body(ApiError.of(status));
    }
}
