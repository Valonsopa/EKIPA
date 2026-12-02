package app.ekipa.api.teammatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CheckInTokenSignerTest {
    private static final String SECRET = "unit-test-secret-that-is-long-enough-0123";

    private final CheckInTokenSigner signer = new CheckInTokenSigner(SECRET, false);
    private final CheckInTokenSigner.Claims claims = new CheckInTokenSigner.Claims(
            UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), Instant.parse("2026-12-03T10:02:00Z"));

    @Test
    void signedTokenRoundTripsItsClaims() {
        String token = signer.sign(claims);
        assertThat(token).startsWith("ekc1.").hasSizeLessThan(200);
        assertThat(signer.verify(token)).contains(claims);
    }

    @Test
    void rejectsChangedPayloadSignatureOrOtherSecret() {
        String token = signer.sign(claims);
        int dot = token.lastIndexOf('.');
        char changed = token.charAt(10) == 'A' ? 'B' : 'A';
        String changedPayload = token.substring(0, 10) + changed + token.substring(11);
        String changedSignature = token.substring(0, dot + 1) + (token.charAt(dot + 1) == 'A' ? 'B' : 'A')
                + token.substring(dot + 2);
        CheckInTokenSigner otherSecret = new CheckInTokenSigner("another-secret-that-is-long-enough-9876", false);

        assertThat(signer.verify(changedPayload)).isEmpty();
        assertThat(signer.verify(changedSignature)).isEmpty();
        assertThat(signer.verify(otherSecret.sign(claims))).isEmpty();
        assertThat(signer.verify("ekc1.not-base64!.x")).isEmpty();
        assertThat(signer.verify("something else")).isEmpty();
        assertThat(signer.verify(null)).isEmpty();
    }

    @Test
    void isUnavailableWithoutSecretAndRejectsShortSecrets() {
        CheckInTokenSigner disabled = new CheckInTokenSigner("", false);
        assertThat(disabled.isAvailable()).isFalse();
        assertThatThrownBy(() -> disabled.sign(claims)).isInstanceOf(IllegalStateException.class);
        assertThat(new CheckInTokenSigner("", true).isAvailable()).isTrue();
        assertThatThrownBy(() -> new CheckInTokenSigner("too-short", false))
                .isInstanceOf(IllegalStateException.class);
    }
}
