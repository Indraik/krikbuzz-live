package com.krikbuzz.live.auth;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {
    @Query("select u from User u where lower(u.email) = lower(:email)")
    Optional<User> findByEmailIgnoreCase(@Param("email") String email);

    // Let the unique expression index arbitrate concurrent signup and bootstrap attempts.
    @Modifying
    @Query(value = """
        INSERT INTO users (name, email, password_hash, role)
        VALUES (:name, :email, :hash, :role)
        ON CONFLICT (lower(email)) DO NOTHING
        """, nativeQuery = true)
    int insertIfAbsent(@Param("name") String name, @Param("email") String email,
                       @Param("hash") String hash, @Param("role") String role);
}
