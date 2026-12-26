package com.krikbuzz.live.auth;

import com.krikbuzz.live.auth.dto.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Service
public class AuthService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService tokens;
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder passwords, JwtService tokens) {
        this.users = users;
        this.passwords = passwords;
        this.tokens = tokens;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public AuthResponse signup(SignupRequest request) {
        if (users.insertIfAbsent(request.name(), request.email(), passwords.encode(request.password()),
                Role.FAN.name()) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        return authenticated(users.findByEmailIgnoreCase(request.email()).orElseThrow());
    }

    public AuthResponse login(LoginRequest request) {
        // Do the same BCrypt work for an unknown email.
        var user = users.findByEmailIgnoreCase(request.email());
        var hash = user.map(User::passwordHash).orElse(dummyHash);
        if (!SignupRequest.fitsBCrypt(request.password())
                || !passwords.matches(request.password(), hash) || user.isEmpty()) {
            throw new BadCredentialsException("Invalid credentials");
        }
        return authenticated(user.get());
    }

    public UserResponse currentUser(long id) {
        return users.findById(id).map(UserResponse::from)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));
    }

    private AuthResponse authenticated(User user) {
        return new AuthResponse(tokens.issue(user), UserResponse.from(user));
    }
}
