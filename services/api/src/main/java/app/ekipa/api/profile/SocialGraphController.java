package app.ekipa.api.profile;

import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1")
public class SocialGraphController {
    private final SocialGraphService socialGraphService;
    private final UserRateLimitService rateLimitService;

    public SocialGraphController(
            SocialGraphService socialGraphService,
            UserRateLimitService rateLimitService) {
        this.socialGraphService = socialGraphService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping("/friends/requests")
    public FriendRequestResponse sendFriendRequest(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody UserIdRequest request) {
        rateLimitService.consume(principal.userId(), "friend-request", 10, Duration.ofHours(1));
        return socialGraphService.sendRequest(principal.userId(), request.userId());
    }

    @GetMapping("/friends/requests")
    public List<FriendRequestResponse> listFriendRequests(
            @AuthenticationPrincipal AuthPrincipal principal) {
        return socialGraphService.listRequests(principal.userId());
    }

    @PostMapping("/friends/{userId}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acceptFriendRequest(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID userId) {
        socialGraphService.acceptRequest(principal.userId(), userId);
    }

    @PostMapping("/friends/{userId}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void declineFriendRequest(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID userId) {
        socialGraphService.declineRequest(principal.userId(), userId);
    }

    @DeleteMapping("/friends/requests/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelFriendRequest(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID userId) {
        socialGraphService.cancelRequest(principal.userId(), userId);
    }

    @GetMapping("/friends")
    public List<SocialUserResponse> listFriends(@AuthenticationPrincipal AuthPrincipal principal) {
        return socialGraphService.listFriends(principal.userId());
    }

    @DeleteMapping("/friends/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unfriend(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID userId) {
        socialGraphService.unfriend(principal.userId(), userId);
    }

    @PostMapping("/blocks")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void blockUser(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody UserIdRequest request) {
        socialGraphService.block(principal.userId(), request.userId());
    }

    @GetMapping("/blocks")
    public List<SocialUserResponse> listBlockedUsers(@AuthenticationPrincipal AuthPrincipal principal) {
        return socialGraphService.listBlocks(principal.userId());
    }

    @DeleteMapping("/blocks/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblockUser(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID userId) {
        socialGraphService.unblock(principal.userId(), userId);
    }
}
