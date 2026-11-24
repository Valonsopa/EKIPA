package app.ekipa.api.team;

import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/admin/team-creator-licenses")
public class TeamCreatorLicenseAdminController {
    private final TeamCreatorLicenseAdminService licenseService;

    public TeamCreatorLicenseAdminController(TeamCreatorLicenseAdminService licenseService) {
        this.licenseService = licenseService;
    }

    @GetMapping
    public List<TeamCreatorLicenseResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "userId", required = false) UUID userId) {
        return licenseService.list(principal.userId(), userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeamCreatorLicenseResponse grant(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody TeamCreatorLicenseGrantRequest request) {
        return licenseService.grant(principal.userId(), request);
    }

    @PostMapping("/{id}/revoke")
    public TeamCreatorLicenseResponse revoke(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody TeamCreatorLicenseRevokeRequest request) {
        return licenseService.revoke(principal.userId(), id, request);
    }

    @GetMapping("/{id}/events")
    public List<TeamCreatorLicenseEventResponse> events(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        return licenseService.events(principal.userId(), id);
    }
}
