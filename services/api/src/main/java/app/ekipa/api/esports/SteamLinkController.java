package app.ekipa.api.esports;

import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SteamLinkController {
    private final SteamLinkService steamLinkService;

    public SteamLinkController(SteamLinkService steamLinkService) {
        this.steamLinkService = steamLinkService;
    }

    @GetMapping("/v1/me/steam")
    public SteamLinkStatusResponse status(@AuthenticationPrincipal AuthPrincipal principal) {
        return steamLinkService.status(principal.userId());
    }

    @PostMapping("/v1/me/steam/link")
    @ResponseStatus(HttpStatus.CREATED)
    public SteamLinkStartResponse start(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody(required = false) SteamLinkStartRequest request) {
        return steamLinkService.start(principal.userId(), request == null ? null : request.appRedirectUri());
    }

    @DeleteMapping("/v1/me/steam")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unlink(@AuthenticationPrincipal AuthPrincipal principal) {
        steamLinkService.unlink(principal.userId());
    }

    /** Steam sends the browser here after sign-in; the state in the URL identifies the link attempt. */
    @GetMapping(SteamOpenId.RETURN_PATH)
    public ResponseEntity<Void> openIdReturn(@RequestParam MultiValueMap<String, String> query) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(steamLinkService.complete(query))
                .cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer")
                .build();
    }
}
