package app.ekipa.api.media;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.media.PortraitService.Portrait;
import app.ekipa.api.security.AuthPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PortraitController {
    private final PortraitService portraits;

    public PortraitController(PortraitService portraits) {
        this.portraits = portraits;
    }

    @PutMapping(value = "/v1/me/portrait", consumes = {MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE,
            MediaType.APPLICATION_OCTET_STREAM_VALUE})
    public Portrait upload(@AuthenticationPrincipal AuthPrincipal p, @RequestBody byte[] body,
                           @RequestParam(defaultValue = "false") boolean removeBackground) {
        return portraits.upload(p.userId(), body, removeBackground);
    }

    @GetMapping("/v1/me/portrait")
    public ResponseEntity<byte[]> read(@AuthenticationPrincipal AuthPrincipal p) {
        return portraits.read(p.userId())
                .map(bytes -> ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(bytes))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND));
    }

    @DeleteMapping("/v1/me/portrait")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthPrincipal p) {
        portraits.deleteFor(p.userId());
    }
}
