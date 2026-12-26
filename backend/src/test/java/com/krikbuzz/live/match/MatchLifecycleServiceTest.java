package com.krikbuzz.live.match;

import com.krikbuzz.live.scoring.Innings;
import com.krikbuzz.live.scoring.InningsRepository;
import com.krikbuzz.live.team.*;
import java.util.Optional;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MatchLifecycleServiceTest {
    @Test
    void completedGameRollsIntoNextSessionWithoutResettingSequence() {
        var sessions = mock(MatchSessionRepository.class);
        var innings = mock(InningsRepository.class);
        var players = mock(PlayerRepository.class);
        var service = new MatchLifecycleService(sessions, innings, players);
        var a = mock(Team.class);
        var b = mock(Team.class);
        when(a.getId()).thenReturn(1L);
        when(b.getId()).thenReturn(2L);
        when(a.getName()).thenReturn("India");
        var fixture = new Match();
        fixture.setId("demo");
        fixture.setLastSeq(501);
        fixture.setTeamA(a);
        fixture.setTeamB(b);
        var previous = new MatchSession();
        previous.setSessionNumber(2);
        previous.setMatch(fixture);
        previous.setStatus(PlayStatus.RUNNING);
        var chase = new Innings();
        chase.setSession(previous);
        chase.setInningsNumber(2);
        chase.setBattingTeam(b);
        chase.setBowlingTeam(a);
        chase.setTarget(151);
        chase.setTotalRuns(146);
        service.finish(chase);
        assertEquals(PlayStatus.COMPLETED, previous.getStatus());
        assertEquals(a, previous.getWinnerTeam());
        assertEquals("India won by 4 runs", previous.getResultDescription());

        var lineup = IntStream.rangeClosed(1, 11).mapToObj(n -> {
            var player = new Player();
            player.setBattingOrder(n);
            player.setPlayingRole(n > 6 ? PlayingRole.BOWLER : PlayingRole.BATTER);
            return player;
        }).toList();
        when(players.findByTeamIdOrderByBattingOrder(anyLong())).thenReturn(lineup);
        when(sessions.findFirstByMatchIdOrderBySessionNumberDesc("demo")).thenReturn(Optional.of(previous));
        when(sessions.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(innings.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var next = service.resume(fixture);
        assertEquals(3, next.getSession().getSessionNumber());
        assertEquals(PlayStatus.RUNNING, next.getStatus());
        assertEquals(501, next.getMatch().getLastSeq());
        assertEquals(1, next.getInningsNumber());
        assertEquals(1, next.getStriker().getBattingOrder());
        assertEquals(2, next.getNonStriker().getBattingOrder());
        assertEquals(7, next.getCurrentBowler().getBattingOrder());
    }
}
