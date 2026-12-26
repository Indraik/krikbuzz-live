package com.krikbuzz.live.auth.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.*;

import java.nio.charset.StandardCharsets;

@JsonIgnoreProperties("role")
public record SignupRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(max = 100) String name) {

    public SignupRequest {
        email = LoginRequest.normalizeEmail(email);
        name = name == null ? null : name.strip();
    }

    @AssertTrue
    public boolean isPasswordEncodable() {
        return password == null || fitsBCrypt(password);
    }

    public static boolean fitsBCrypt(String password) {
        return password.length() <= 72 && StandardCharsets.UTF_8.newEncoder().canEncode(password)
                && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    @Override
    public String toString() {
        return "SignupRequest[redacted]";
    }
}
