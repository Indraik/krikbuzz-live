package com.krikbuzz.live.notification;

import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {
    // The unique endpoint is also the lock for concurrent opt-ins. Never reassign its owner.
    @Query(value = """
            insert into push_subscriptions (user_id,endpoint,p256dh,auth)
            values (:owner,:endpoint,:key,:auth)
            on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth
            where push_subscriptions.user_id=excluded.user_id
            returning id
            """, nativeQuery = true)
    Optional<Long> register(long owner, String endpoint, @Param("key") String publicKey, String auth);

    @Modifying
    @Query(value = """
            insert into push_match_opt_ins (subscription_id,match_id,last_seq)
            select :device,id,last_seq from matches where id=:match
            on conflict do nothing
            """, nativeQuery = true)
    void optIn(long device, String match);

    @Query(value = "select id from push_subscriptions where endpoint=:endpoint and user_id=:owner for update", nativeQuery = true)
    Optional<Long> lockOwned(String endpoint, long owner);

    @Modifying
    @Query(value = "delete from push_match_opt_ins where match_id=:match and subscription_id=:device", nativeQuery = true)
    int optOut(long device, String match);

    @Modifying
    @Query(value = """
            delete from push_subscriptions where id=:device and not exists
            (select 1 from push_match_opt_ins where subscription_id=:device)
            """, nativeQuery = true)
    void prune(long device);

    @Query(value = """
            select subscription_id from push_match_opt_ins where match_id=:match and last_seq<:seq
            and subscription_id>:after order by subscription_id limit 64
            """, nativeQuery = true)
    List<Long> candidates(String match, long seq, long after);

    @Transactional
    @Modifying
    @Query(value = """
            update push_match_opt_ins set last_seq=:seq
            where subscription_id=:device and match_id=:match and last_seq<:seq
            """, nativeQuery = true)
    int claim(long device, String match, long seq);

    @Query(value = """
            select s.* from push_subscriptions s join push_match_opt_ins o on s.id=o.subscription_id
            where s.id=:device and o.match_id=:match and o.last_seq=:seq
            """, nativeQuery = true)
    Optional<PushSubscription> active(long device, String match, long seq);

    @Transactional
    @Modifying
    @Query(value = "delete from push_subscriptions where id=:device and auth=:auth and p256dh=:key", nativeQuery = true)
    void expire(long device, String auth, @Param("key") String publicKey);

    interface Wicket {
        String getBatter();
        String getTeam();
        int getRuns();
        int getWickets();
        int getLegal();
    }

    @Query(value = """
            select p.name as batter,t.short_code as team,b.score_after as runs,
                   b.wickets_after as wickets,b.legal_ball_count_after as legal
            from balls b join players p on p.id=b.dismissed_player_id
            join innings i on i.id=b.innings_id join teams t on t.id=i.batting_team_id
            where b.match_id=:match and b.seq=:seq and i.session_id=:session and b.is_wicket
            and b.created_at > current_timestamp - interval '60 seconds'
            """, nativeQuery = true)
    Optional<Wicket> wicket(String match, long session, long seq);
}
