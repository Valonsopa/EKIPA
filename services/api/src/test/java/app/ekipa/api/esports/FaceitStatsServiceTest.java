package app.ekipa.api.esports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import app.ekipa.api.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** AC-22: FACEIT stats have an explicit state and are never invented. */
class FaceitStatsServiceTest {
    private static final String STEAM_ID = "76561197960287930";
    private static final FaceitStats STATS = new FaceitStats("p-1", "besa", 7, 1650);

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-03T10:00:00Z"));
    private final SteamLinkService steamLinks = mock(SteamLinkService.class);
    private final UUID user = UUID.randomUUID();

    /** Answers queued results in order; an exception in the queue is thrown. */
    private static final class ScriptedClient implements FaceitClient {
        private final Deque<Object> answers = new ArrayDeque<>();
        int calls;

        ScriptedClient then(Object answer) {
            answers.add(answer);
            return this;
        }

        @Override
        public boolean isAvailable() {
            return true;
        }

        @Override
        @SuppressWarnings("unchecked")
        public Optional<FaceitStats> findCs2Stats(String steamId64) throws FaceitUnavailableException {
            calls++;
            Object answer = answers.removeFirst();
            if (answer instanceof FaceitUnavailableException failure) {
                throw failure;
            }
            return (Optional<FaceitStats>) answer;
        }
    }

    private FaceitStatsService service(FaceitClient client) {
        when(steamLinks.linkedSteamId(user)).thenReturn(Optional.of(STEAM_ID));
        return new FaceitStatsService(client, steamLinks, clock, Duration.ofMinutes(5), Duration.ofHours(24));
    }

    private static void assertUnavailable(FaceitStatsResponse response, FaceitStatsResponse.Reason reason) {
        assertThat(response.status()).isEqualTo(FaceitStatsResponse.Status.UNAVAILABLE);
        assertThat(response.reason()).isEqualTo(reason);
        assertThat(response.stats()).isNull();
        assertThat(response.fetchedAt()).isNull();
    }

    @Test
    void withoutAnApiKeyTheStateIsNotConfigured() {
        FaceitStatsService service = service(new UnavailableFaceitClient());
        assertUnavailable(service.forUser(user), FaceitStatsResponse.Reason.NOT_CONFIGURED);
    }

    @Test
    void withoutALinkedSteamAccountThereIsNothingToLookUp() {
        ScriptedClient client = new ScriptedClient();
        FaceitStatsService service = service(client);
        UUID unlinked = UUID.randomUUID();
        when(steamLinks.linkedSteamId(unlinked)).thenReturn(Optional.empty());
        assertUnavailable(service.forUser(unlinked), FaceitStatsResponse.Reason.STEAM_NOT_LINKED);
        assertThat(client.calls).isZero();
    }

    @Test
    void noDataIsUnavailableNotZero() {
        FaceitStatsService service = service(new ScriptedClient().then(Optional.empty()));
        assertUnavailable(service.forUser(user), FaceitStatsResponse.Reason.NO_DATA);
    }

    @Test
    void aProviderFailureWithoutEarlierDataIsUnavailable() {
        FaceitStatsService service = service(new ScriptedClient().then(new FaceitUnavailableException("HTTP 500")));
        assertUnavailable(service.forUser(user), FaceitStatsResponse.Reason.PROVIDER_ERROR);
    }

    @Test
    void realStatsAreReturnedAndCachedBriefly() {
        ScriptedClient client = new ScriptedClient().then(Optional.of(STATS)).then(Optional.empty());
        FaceitStatsService service = service(client);

        FaceitStatsResponse first = service.forUser(user);
        assertThat(first.status()).isEqualTo(FaceitStatsResponse.Status.AVAILABLE);
        assertThat(first.reason()).isNull();
        assertThat(first.stats()).isEqualTo(STATS);
        assertThat(first.fetchedAt()).isEqualTo(clock.instant());

        clock.advance(Duration.ofMinutes(4));
        assertThat(service.forUser(user)).isEqualTo(first);
        assertThat(client.calls).isEqualTo(1);

        clock.advance(Duration.ofMinutes(2));
        assertUnavailable(service.forUser(user), FaceitStatsResponse.Reason.NO_DATA);
        assertThat(client.calls).isEqualTo(2);
    }

    @Test
    void whenFaceitFailsTheLastRealAnswerIsShownAsStaleWithItsTime() {
        Instant fetched = clock.instant();
        ScriptedClient client = new ScriptedClient()
                .then(Optional.of(STATS))
                .then(new FaceitUnavailableException("timeout"))
                .then(new FaceitUnavailableException("timeout"));
        FaceitStatsService service = service(client);
        service.forUser(user);

        clock.advance(Duration.ofMinutes(10));
        FaceitStatsResponse stale = service.forUser(user);
        assertThat(stale.status()).isEqualTo(FaceitStatsResponse.Status.STALE);
        assertThat(stale.reason()).isEqualTo(FaceitStatsResponse.Reason.PROVIDER_ERROR);
        assertThat(stale.stats()).isEqualTo(STATS);
        assertThat(stale.fetchedAt()).isEqualTo(fetched);

        clock.advance(Duration.ofHours(25));
        assertUnavailable(service.forUser(user), FaceitStatsResponse.Reason.PROVIDER_ERROR);
    }
}
