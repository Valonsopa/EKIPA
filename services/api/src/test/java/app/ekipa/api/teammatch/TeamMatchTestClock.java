package app.ekipa.api.teammatch;

import app.ekipa.api.support.MutableClock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** A clock the team-match tests move forward, to reach check-in windows and token expiry. */
@TestConfiguration(proxyBeanMethods = false)
public class TeamMatchTestClock {
    @Bean
    @Primary
    MutableClock teamMatchClock() {
        return new MutableClock(Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }
}
