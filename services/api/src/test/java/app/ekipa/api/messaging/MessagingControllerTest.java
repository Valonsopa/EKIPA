package app.ekipa.api.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** SP-12: the authorisation matrix, including after block, unfriend and leaving. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MessagingControllerTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;

    private String json(String s) {
        return s;
    }

    private UUID openDirect(TestApi.User me, TestApi.User other, int expected) throws Exception {
        var r = mockMvc.perform(post("/v1/conversations").header("Authorization", me.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"DIRECT\",\"userId\":\"" + other.id() + "\"}")).andExpect(status().is(expected)).andReturn();
        return expected == 200 ? UUID.fromString(objectMapper.readTree(r.getResponse().getContentAsString()).get("id").asText()) : null;
    }

    private void send(TestApi.User u, UUID conv, String clientId, String body, int expected) throws Exception {
        mockMvc.perform(post("/v1/conversations/{id}/messages", conv).header("Authorization", u.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"" + body + "\",\"clientId\":\"" + clientId + "\"}"))
                .andExpect(status().is(expected));
    }

    private org.springframework.test.web.servlet.ResultActions report(TestApi.User u, UUID messageId) throws Exception {
        return mockMvc.perform(post("/v1/reports").header("Authorization", u.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"targetType\":\"MESSAGE\",\"targetId\":\"" + messageId + "\",\"reasonCode\":\"HARASSMENT\"}"));
    }

    @Test
    void aMessageCanBeReportedOnlyBySomeoneWhoCouldReadItAndTheModeratorSeesTheText() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("ra");
        TestApi.User b = api.verifiedUser("rb");
        TestApi.User outsider = api.verifiedUser("rc");
        TestApi.User moderator = api.verifiedUser("rm");
        api.grantRole(moderator, "MODERATOR");
        api.makeFriends(a, b);
        UUID conv = openDirect(a, b, 200);
        send(a, conv, "r1", "you are terrible", 201);
        UUID messageId = jdbc.queryForObject("SELECT id FROM messages WHERE conversation_id = ?", UUID.class, conv);

        report(outsider, messageId).andExpect(status().isNotFound());
        report(a, messageId).andExpect(status().is(422)); // own message
        report(b, UUID.randomUUID()).andExpect(status().isNotFound());
        // Blocking closes the conversation, but the person who received the message can still report it.
        mockMvc.perform(post("/v1/blocks").header("Authorization", b.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"" + a.id() + "\"}"));
        var created = report(b, messageId).andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetType").value("MESSAGE")).andReturn();
        String reportId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText();
        report(b, messageId).andExpect(status().isConflict());

        mockMvc.perform(get("/v1/moderation/reports/{id}", reportId).header("Authorization", moderator.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetUserId").value(a.id().toString()))
                .andExpect(jsonPath("$.evidence").value("you are terrible"));
    }

    @Test
    void directChatNeedsFriendshipAndStopsAfterUnfriendOrBlock() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User a = api.verifiedUser("ma");
        TestApi.User b = api.verifiedUser("mb");
        TestApi.User c = api.verifiedUser("mc");
        openDirect(a, b, 404); // not friends yet
        api.makeFriends(a, b);
        UUID conv = openDirect(a, b, 200);
        assertThat(openDirect(b, a, 200)).isEqualTo(conv); // one conversation per pair
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM conversations", Integer.class)).isGreaterThan(0);

        send(a, conv, "c1", "hello", 201);
        send(a, conv, "c1", "hello", 201); // retry: stored message returned
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM messages WHERE conversation_id = ?", Integer.class, conv)).isEqualTo(1);
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", b.bearer()))
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].body").value("hello"));
        // Unread count, then read.
        mockMvc.perform(get("/v1/conversations").header("Authorization", b.bearer())).andExpect(jsonPath("$[0].unread").value(1));
        mockMvc.perform(post("/v1/conversations/{id}/read", conv).header("Authorization", b.bearer())).andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/conversations").header("Authorization", b.bearer())).andExpect(jsonPath("$[0].unread").value(0));

        // An outsider cannot read, write, mark read or mute: 404 like a missing conversation.
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", c.bearer())).andExpect(status().isNotFound());
        send(c, conv, "x", "hi", 404);
        mockMvc.perform(post("/v1/conversations/{id}/read", conv).header("Authorization", c.bearer())).andExpect(status().isNotFound());
        mockMvc.perform(put("/v1/conversations/{id}/mute", conv).header("Authorization", c.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"muted\":true}")).andExpect(status().isNotFound());

        // Validation.
        send(a, conv, "c2", "   ", 400);
        mockMvc.perform(put("/v1/conversations/{id}/mute", conv).header("Authorization", a.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"muted\":true}")).andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/conversations").header("Authorization", a.bearer())).andExpect(jsonPath("$[0].muted").value(true));

        // Block closes it for both directions at once.
        mockMvc.perform(post("/v1/blocks").header("Authorization", b.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"" + a.id() + "\"}")).andExpect(status().is2xxSuccessful());
        send(a, conv, "c3", "still there?", 404);
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", b.bearer())).andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/conversations").header("Authorization", a.bearer())).andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(delete("/v1/blocks/{id}", a.id()).header("Authorization", b.bearer())).andExpect(status().is2xxSuccessful());
        // Blocking also ends the friendship, so unblocking does not reopen the chat; it needs a new friendship.
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", b.bearer())).andExpect(status().isNotFound());
        api.makeFriends(a, b);
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", b.bearer())).andExpect(status().isOk());
        mockMvc.perform(delete("/v1/friends/{id}", a.id()).header("Authorization", b.bearer())).andExpect(status().is2xxSuccessful());
        send(a, conv, "c4", "gone", 404);
    }

    @Test
    void matchChatFollowsParticipationAndTeamChatFollowsMembership() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User owner = api.verifiedUser("go");
        TestApi.User player = api.verifiedUser("gp");
        TestApi.User outsider = api.verifiedUser("gx");
        for (TestApi.User u : new TestApi.User[] {owner, player, outsider}) {
            api.selectActivities(u, "football");
        }
        UUID match = api.createMatch(owner, "football", java.time.Instant.now().plusSeconds(7200));
        mockMvc.perform(post("/v1/conversations").header("Authorization", outsider.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"MATCH\",\"matchId\":\"" + match + "\"}")).andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/join", match).header("Authorization", player.bearer())).andExpect(status().isOk());
        var r = mockMvc.perform(post("/v1/conversations").header("Authorization", player.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"MATCH\",\"matchId\":\"" + match + "\"}")).andExpect(status().isOk()).andReturn();
        UUID conv = UUID.fromString(objectMapper.readTree(r.getResponse().getContentAsString()).get("id").asText());
        send(player, conv, "m1", "see you at 8", 201);
        mockMvc.perform(get("/v1/conversations/{id}/messages", conv).header("Authorization", owner.bearer())).andExpect(jsonPath("$", hasSize(1)));
        send(outsider, conv, "m2", "hi", 404);

        // Leaving the match closes access immediately.
        mockMvc.perform(post("/v1/matches/{id}/leave", match).header("Authorization", player.bearer())).andExpect(status().is2xxSuccessful());
        send(player, conv, "m3", "late", 404);

        // Team chat.
        api.grantCreatorLicense(owner, "football");
        UUID team = api.createTeam(owner, "football", "Chat FC " + UUID.randomUUID().toString().substring(0, 4));
        mockMvc.perform(post("/v1/conversations").header("Authorization", player.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"TEAM\",\"teamId\":\"" + team + "\"}")).andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/conversations").header("Authorization", owner.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"TEAM\",\"teamId\":\"" + team + "\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/v1/conversations").header("Authorization", owner.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"kind\":\"NOPE\"}")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/v1/conversations")).andExpect(status().isUnauthorized());
    }
}
