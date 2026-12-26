package com.krikbuzz.live.auth.dto;

import com.krikbuzz.live.auth.Role;
import com.krikbuzz.live.auth.User;

public record UserResponse(Long id, String email, String name, Role role) {
    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getEmail(), user.getName(), user.getRole());
    }
}
