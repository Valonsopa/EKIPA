package app.ekipa.api.story;

import app.ekipa.api.security.AuthPrincipal;
import app.ekipa.api.story.StoryService.StoryGroup;
import app.ekipa.api.story.StoryService.StoryItem;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Photo posts after a match, seen by friends for 24 hours (the story row on the Chats tab). */
@RestController
public class StoryController {
    private final StoryService stories;

    public StoryController(StoryService stories) {
        this.stories = stories;
    }

    /** The picture is the raw request body (PNG or JPEG); caption and match travel as query parameters. */
    @PostMapping(value = "/v1/stories", consumes = {MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE,
            MediaType.APPLICATION_OCTET_STREAM_VALUE})
    @ResponseStatus(HttpStatus.CREATED)
    public StoryItem create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody byte[] body,
                            @RequestParam(required = false) String caption,
                            @RequestParam(required = false) UUID matchId) {
        return stories.create(p.userId(), body, caption, matchId);
    }

    @GetMapping("/v1/stories")
    public List<StoryGroup> feed(@AuthenticationPrincipal AuthPrincipal p) {
        return stories.feed(p.userId());
    }

    @GetMapping("/v1/stories/{storyId}/image")
    public ResponseEntity<byte[]> image(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID storyId) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).body(stories.image(p.userId(), storyId));
    }

    @PostMapping("/v1/stories/{storyId}/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void seen(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID storyId) {
        stories.markSeen(p.userId(), storyId);
    }

    @DeleteMapping("/v1/stories/{storyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AuthPrincipal p, @PathVariable UUID storyId) {
        stories.delete(p.userId(), storyId);
    }
}
