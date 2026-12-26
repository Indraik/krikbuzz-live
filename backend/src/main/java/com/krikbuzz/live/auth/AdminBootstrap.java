package com.krikbuzz.live.auth;

import com.krikbuzz.live.auth.dto.SignupRequest;
import jakarta.validation.Validator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Component
public class AdminBootstrap implements ApplicationRunner {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final Validator validator;
    private final SignupRequest admin;

    public AdminBootstrap(UserRepository users, PasswordEncoder passwords, Validator validator,
                          @Value("${krikbuzz.admin.email:}") String email,
                          @Value("${krikbuzz.admin.password:}") String password,
                          @Value("${krikbuzz.admin.name:}") String name) {
        this.users = users;
        this.passwords = passwords;
        this.validator = validator;
        this.admin = new SignupRequest(email, password, name);
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!StringUtils.hasText(admin.email()) || !StringUtils.hasText(admin.name())
                || !StringUtils.hasText(admin.password())) {
            return;
        }
        if (!validator.validate(admin).isEmpty()) {
            throw new IllegalStateException("Invalid admin bootstrap configuration");
        }
        users.insertIfAbsent(admin.name(), admin.email(), passwords.encode(admin.password()), Role.ADMIN.name());
    }
}
