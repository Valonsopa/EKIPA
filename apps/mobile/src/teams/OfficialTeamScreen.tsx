import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  archiveOfficialTeam,
  createOfficialTeam,
  inviteToOfficialTeam,
  listOfficialTeams,
  listOfficialTeamInvitations,
  listOfficialTeamMembers,
  respondToOfficialTeamInvitation,
  removeOfficialTeamMember,
  SessionExpiredError,
  type Activity,
  type OfficialTeam,
  type OfficialTeamInvitation,
  type OfficialTeamMember,
} from "../api";

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  onClose: () => void;
  onSessionExpired: () => void;
};

export function OfficialTeamScreen({ locale, activities, selectedActivitySlugs, onClose, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [invitations, setInvitations] = useState<OfficialTeamInvitation[]>([]);
  const [roster, setRoster] = useState<Record<string, OfficialTeamMember[]>>({});
  const [activity, setActivity] = useState(selectedActivitySlugs[0] ?? "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [inviteUserId, setInviteUserId] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedTeams, loadedInvitations] = await Promise.all([
        listOfficialTeams(activity || undefined, query, locale),
        listOfficialTeamInvitations(),
      ]);
      setTeams(loadedTeams);
      setInvitations(loadedInvitations);
      setError("");
    } catch (caught) {
      if (caught instanceof SessionExpiredError) return onSessionExpired();
      setError(copy.officialTeamError);
    } finally {
      setLoading(false);
    }

  }, [activity, copy.officialTeamError, locale, onSessionExpired, query]);

  useEffect(() => { void load(); }, [load]);

  async function create() {
    if (!activity || name.trim().length < 3) return;
    setBusy(true);
    try {
      await createOfficialTeam({ activitySlug: activity, name: name.trim(), description: description.trim() });
      setName("");
      setDescription("");
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.officialTeamEligibilityError);
    } finally {
      setBusy(false);
    }
  }

  async function archive(team: OfficialTeam) {
    setBusy(true);
    try {
      await archiveOfficialTeam(team.id);
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.officialTeamError);
    } finally {
      setBusy(false);
    }
  }

  async function invite(team: OfficialTeam) {
      const userId = inviteUserId.trim();
      if (!userId) return;
      setBusy(true);
      try {
        await inviteToOfficialTeam(team.id, userId);
        setInviteUserId("");
        await load();
      } catch (caught) {
        if (caught instanceof SessionExpiredError) onSessionExpired();
        else setError(copy.officialTeamError);
      } finally {
        setBusy(false);
      }
  }

  async function respond(invitation: OfficialTeamInvitation, response: "accept" | "decline") {
    setBusy(true);
    try {
      await respondToOfficialTeamInvitation(invitation.id, response);
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.officialTeamError);
    } finally {
      setBusy(false);
    }
  }

  async function showRoster(team: OfficialTeam) {
    try {
      const members = await listOfficialTeamMembers(team.id);
      setRoster((current) => ({ ...current, [team.id]: members }));
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.officialTeamError);
    }
  }

  async function removeMember(team: OfficialTeam, member: OfficialTeamMember) {
    setBusy(true);
    try {
      await removeOfficialTeamMember(team.id, member.userId);
      setRoster((current) => ({
        ...current,
        [team.id]: current[team.id]?.filter((rosterMember) => rosterMember.userId !== member.userId) ?? [],
      }));
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.officialTeamError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable onPress={onClose}><Text style={styles.close}>{copy.close}</Text></Pressable>
      </View>
      <Text style={styles.title}>{copy.officialTeamsTitle}</Text>
      <Text style={styles.description}>{copy.officialTeamsDescription}</Text>
      <TextInput value={name} onChangeText={setName} placeholder={copy.officialTeamName} placeholderTextColor="#72796b" style={styles.input} />
      <TextInput value={description} onChangeText={setDescription} placeholder={copy.officialTeamDescription} placeholderTextColor="#72796b" style={styles.input} />
      <TextInput value={inviteUserId} onChangeText={setInviteUserId} placeholder={copy.officialTeamInviteUserId} placeholderTextColor="#72796b" style={styles.input} />
      <View style={styles.activityRow}>
        {activities.filter((item) => selectedActivitySlugs.includes(item.slug)).map((item) => (
          <Pressable key={item.slug} onPress={() => setActivity(item.slug)} style={[styles.chip, activity === item.slug && styles.selectedChip]}>
            <Text style={styles.chipText}>{item.name}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable disabled={busy || name.trim().length < 3 || !activity} onPress={() => void create()} style={styles.button}>
        <Text style={styles.buttonText}>{copy.officialTeamCreate}</Text>
      </Pressable>
      <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void load()} placeholder={copy.officialTeamSearch} placeholderTextColor="#72796b" style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color="#d7f36b" /> : teams.map((team) => (
        <View key={team.id} style={styles.card}>
          <Text style={styles.teamName}>{team.name}</Text>
          <Text style={styles.meta}>{team.activityName} · {team.memberCount} · {team.status}</Text>
          {team.viewerStatus === "OWNER" ? <Pressable disabled={busy} onPress={() => void archive(team)}><Text style={styles.action}>{copy.officialTeamArchive}</Text></Pressable> : null}
          {team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN" ? <Pressable disabled={busy} onPress={() => void invite(team)}><Text style={styles.action}>{copy.officialTeamInvite}</Text></Pressable> : null}
          <Pressable onPress={() => void showRoster(team)}><Text style={styles.action}>{copy.officialTeamRoster}</Text></Pressable>
          {roster[team.id]?.map((member) => (
            <View key={member.userId} style={styles.activityRow}>
              <Text style={styles.meta}>@{member.username} · {member.role}</Text>
              {(team.viewerStatus === "OWNER" && member.role !== "OWNER"
                || team.viewerStatus === "CAPTAIN" && member.role === "MEMBER") ? (
                <Pressable disabled={busy} onPress={() => void removeMember(team, member)}>
                  <Text style={styles.action}>{copy.officialTeamRemoveMember}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {invitations.filter((item) => item.incoming && item.status === "PENDING").map((invitation) => (
        <View key={invitation.id} style={styles.card}>
          <Text style={styles.teamName}>{invitation.teamName}</Text>
          <Text style={styles.meta}>{invitation.inviterUsername}</Text>
          <View style={styles.activityRow}>
            <Pressable disabled={busy} onPress={() => void respond(invitation, "accept")}><Text style={styles.action}>{copy.officialTeamAccept}</Text></Pressable>
            <Pressable disabled={busy} onPress={() => void respond(invitation, "decline")}><Text style={styles.action}>{copy.officialTeamDecline}</Text></Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, gap: 14, backgroundColor: "#11150f", flexGrow: 1 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#d7f36b", fontSize: 22, fontWeight: "800" },
  close: { color: "#d7f36b", fontWeight: "700" },
  title: { color: "#f5f7ef", fontSize: 28, fontWeight: "800" },
  description: { color: "#b9c1ae", lineHeight: 20 },
  input: { backgroundColor: "#20271c", color: "#f5f7ef", borderRadius: 10, padding: 13 },
  activityRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { padding: 10, borderRadius: 18, backgroundColor: "#20271c" },
  selectedChip: { backgroundColor: "#607d28" },
  chipText: { color: "#f5f7ef" },
  button: { backgroundColor: "#d7f36b", padding: 14, borderRadius: 10, alignItems: "center" },
  buttonText: { color: "#11150f", fontWeight: "800" },
  error: { color: "#ff9d9d" },
  card: { backgroundColor: "#20271c", borderRadius: 12, padding: 15, gap: 5 },
  teamName: { color: "#f5f7ef", fontSize: 18, fontWeight: "700" },
  meta: { color: "#b9c1ae" },
  action: { color: "#d7f36b", fontWeight: "700" },
});
