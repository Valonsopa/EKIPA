package app.ekipa.api.messaging;

import app.ekipa.api.messaging.MessagingModels.ConversationResponse;
import app.ekipa.api.messaging.MessagingModels.MessageResponse;
import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/conversations")
public class MessagingController {
    private final MessagingService service;
    private final UserRateLimitService rateLimit;

    public MessagingController(MessagingService service, UserRateLimitService rateLimit) {
        this.service = service;
        this.rateLimit = rateLimit;
    }

    @GetMapping
    public List<ConversationResponse> list(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) String kind) {
        return service.list(p.userId(), kind);
    }

    @PostMapping
    public ConversationResponse open(@AuthenticationPrincipal AuthPrincipal p, @Valid @RequestBody MessagingModels.OpenRequest r) {
        rateLimit.consume(p.userId(), "conversation-open", 30, Duration.ofMinutes(1));
        return service.open(p.userId(), r);
    }

    @GetMapping("/{id}/messages")
    public List<MessageResponse> messages(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID id,
            @RequestParam(required = false) Instant before, @RequestParam(defaultValue = "50") int limit) {
        return service.messages(p.userId(), id, before, limit);
    }

    @PostMapping("/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageResponse send(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID id,
            @Valid @RequestBody MessagingModels.SendRequest r) {
        rateLimit.consume(p.userId(), "message-send", 30, Duration.ofMinutes(1));
        return service.send(p.userId(), id, r);
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID id) {
        service.read(p.userId(), id);
    }

    @PutMapping("/{id}/mute")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mute(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID id, @RequestBody MessagingModels.MuteRequest r) {
        service.mute(p.userId(), id, r.muted());
    }
}
