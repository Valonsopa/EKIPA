package app.ekipa.api.esports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** AC-22: the FACEIT HTTP client is used only when an API key is configured. */
class FaceitClientSelectionTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            // Like the real application: "PT3S" in properties becomes a Duration.
            .withInitializer(context -> context.getBeanFactory()
                    .setConversionService(ApplicationConversionService.getSharedInstance()))
            .withBean(ObjectMapper.class, ObjectMapper::new)
            .withUserConfiguration(FaceitConfiguration.class);

    @Test
    void withoutAKeyFaceitIsUnavailable() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(FaceitClient.class);
            assertThat(context.getBean(FaceitClient.class)).isInstanceOf(UnavailableFaceitClient.class);
            assertThat(context.getBean(FaceitClient.class).isAvailable()).isFalse();
        });
        runner.withPropertyValues("app.faceit.api-key=  ").run(context ->
                assertThat(context.getBean(FaceitClient.class)).isInstanceOf(UnavailableFaceitClient.class));
    }

    @Test
    void aKeySwitchesOnTheHttpClient() {
        runner.withPropertyValues("app.faceit.api-key=test-key-not-secret").run(context -> {
            assertThat(context.getBean(FaceitClient.class)).isInstanceOf(HttpFaceitClient.class);
            assertThat(context.getBean(FaceitClient.class).isAvailable()).isTrue();
        });
    }
}
