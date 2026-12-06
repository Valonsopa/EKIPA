package app.ekipa.api.notification;

import app.ekipa.api.notification.NotificationService.Item;
import app.ekipa.api.notification.NotificationService.Preferences;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class NotificationController {
    public record DeviceRequest(@NotBlank @Size(max = 255) String token, @NotBlank String platform) {
    }

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    @GetMapping("/v1/notifications")
    public Map<String, Object> list(@AuthenticationPrincipal AuthPrincipal p) {
        List<Item> items = service.list(p.userId());
        return Map.of("unread", items.stream().filter(i -> !i.read()).count(), "items", items);
    }

    @PostMapping("/v1/notifications/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID id) {
        service.markRead(p.userId(), id);
    }

    @PostMapping("/v1/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void readAll(@AuthenticationPrincipal AuthPrincipal p) {
        service.markAllRead(p.userId());
    }

    @GetMapping("/v1/me/notification-preferences")
    public Preferences preferences(@AuthenticationPrincipal AuthPrincipal p) {
        return service.preferences(p.userId());
    }

    @PutMapping("/v1/me/notification-preferences")
    public Preferences save(@AuthenticationPrincipal AuthPrincipal p, @RequestBody Preferences body) {
        return service.savePreferences(p.userId(), body);
    }

    @PostMapping("/v1/me/devices")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void register(@AuthenticationPrincipal AuthPrincipal p, @Valid @RequestBody DeviceRequest body) {
        service.registerDevice(p.userId(), body.token(), body.platform());
    }

    @DeleteMapping("/v1/me/devices/{token}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unregister(@AuthenticationPrincipal AuthPrincipal p, @PathVariable String token) {
        service.unregisterDevice(p.userId(), token);
    }
}
