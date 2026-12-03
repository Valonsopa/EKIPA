import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import { Avatar, PrimaryButton, TeamCard, ThemedInput as TextInput } from "../theme/components";
import { SportSelector, useSportTheme } from "../theme/sportTheme";
import { ReportButton } from "../moderation/ReportButton";
import { TeamAvailabilityPanel } from "./TeamAvailabilityPanel";

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  onClose: () => void;
  onSessionExpired: () => void;
  /** Opens team-vs-team matches (challenges, roster lock, check-in). */
  onOpenTeamMatches?: () => void;
  /** Opens tournaments (groups, knockout brackets, ranked results). */
  onOpenTournaments?: () => void;
};

export function OfficialTeamScreen({
  locale,
  activities,
  selectedActivitySlugs,
  onClose,
  onSessionExpired,
  onOpenTeamMatches,
  onOpenTournaments,
}: Props) {
  const copy = getCopy(locale);
  const { activeSportId, activeTheme, setActiveSport } = useSportTheme();
  const [teams, setTeams] = useState<OfficialTeam[]>([]);
  const [invitations, setInvitations] = useState<OfficialTeamInvitation[]>([]);
  const [roster, setRoster] = useState<Record<string, OfficialTeamMember[]>>({});
  const [activity, setActivity] = useState(selectedActivitySlugs[0] ?? "");
  const [filterActivity, setFilterActivity] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [inviteUserId, setInviteUserId] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedActivities = activities.filter((item) => selectedActivitySlugs.includes(item.slug));

  useEffect(() => {
    if (activeSportId === "all" || !selectedActivitySlugs.includes(activeSportId)) {
      setFilterActivity("");
      setActivity((current) =>
        selectedActivitySlugs.includes(current) ? current : selectedActivitySlugs[0] ?? "",
      );
    } else {
      setActivity(activeSportId);
      setFilterActivity(activeSportId);
    }
  }, [activeSportId, selectedActivitySlugs]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedTeams, loadedInvitations] = await Promise.all([
        listOfficialTeams(filterActivity || undefined, query, locale),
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

  }, [copy.officialTeamError, filterActivity, locale, onSessionExpired, query]);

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
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable onPress={onClose}><Text style={styles.close}>{copy.close}</Text></Pressable>
      </View>
      <Text style={styles.title}>{copy.officialTeamsTitle}</Text>
      <Text style={styles.description}>{copy.officialTeamsDescription}</Text>
      {onOpenTeamMatches ? (
        <PrimaryButton label={copy.teamMatchesOpen} secondary icon="sword-cross" onPress={onOpenTeamMatches} style={styles.button} />
      ) : null}
      {onOpenTournaments ? (
        <PrimaryButton label={copy.tournamentsOpen} secondary icon="tournament" onPress={onOpenTournaments} style={styles.button} />
      ) : null}
      <SportSelector
        activities={selectedActivities}
        selectedSportId={activeSportId}
        allLabel={copy.allActivities}
        onSelect={(sportId) => {
          setActiveSport(sportId);
          setFilterActivity(sportId === "all" ? "" : sportId);
          if (selectedActivitySlugs.includes(sportId)) setActivity(sportId);
        }}
      />
      <TextInput value={name} onChangeText={setName} placeholder={copy.officialTeamName} placeholderTextColor="#72796b" style={styles.input} />
      <TextInput value={description} onChangeText={setDescription} placeholder={copy.officialTeamDescription} placeholderTextColor="#72796b" style={styles.input} />
      <TextInput value={inviteUserId} onChangeText={setInviteUserId} placeholder={copy.officialTeamInviteUserId} placeholderTextColor="#72796b" style={styles.input} />
      <PrimaryButton
        label={copy.officialTeamCreate}
        onPress={() => void create()}
        loading={busy}
        disabled={name.trim().length < 3 || !activity}
        style={styles.button}
      />
      <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void load()} placeholder={copy.officialTeamSearch} placeholderTextColor="#72796b" style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={activeTheme.accent} /> : teams.map((team) => (
        <TeamCard key={team.id} team={team}>
          {team.viewerStatus === "OWNER" ? <Pressable disabled={busy} onPress={() => void archive(team)}><Text style={styles.action}>{copy.officialTeamArchive}</Text></Pressable> : null}
          {team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN" ? <Pressable disabled={busy} onPress={() => void invite(team)}><Text style={styles.action}>{copy.officialTeamInvite}</Text></Pressable> : null}
          <Pressable onPress={() => void showRoster(team)}><Text style={styles.action}>{copy.officialTeamRoster}</Text></Pressable>
          {team.viewerStatus !== "OWNER" ? (
            <ReportButton locale={locale} targetType="TEAM" targetId={team.id} onSessionExpired={onSessionExpired} />
          ) : null}
          {roster[team.id]?.map((member) => (
            <View key={member.userId} style={styles.activityRow}>
              <View style={styles.memberIdentity}>
                <Avatar name={member.displayName} locale={locale} size={34} />
                <View>
                  <Text style={styles.meta}>{member.displayName} · {member.role}</Text>
                  <Text style={styles.subtleMeta}>@{member.username}</Text>
                </View>
              </View>
              {(team.viewerStatus === "OWNER" && member.role !== "OWNER"
                || team.viewerStatus === "CAPTAIN" && member.role === "MEMBER") ? (
                <Pressable disabled={busy} onPress={() => void removeMember(team, member)}>
                  <Text style={styles.action}>{copy.officialTeamRemoveMember}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </TeamCard>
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
      <TeamAvailabilityPanel
        locale={locale}
        activitySlug={filterActivity || undefined}
        managedTeams={teams.filter((team) => team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN")}
        onSessionExpired={onSessionExpired}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 24, paddingBottom: 48, gap: 14, backgroundColor: "transparent", flexGrow: 1 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  close: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  title: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  description: { color: "#9CA3AF", lineHeight: 20 },
  input: { minHeight: 48, backgroundColor: "#141D29", color: "#FFFFFF", borderColor: "#344153", borderWidth: 1, borderRadius: 12, padding: 13 },
  activityRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  memberIdentity: { flexDirection: "row", alignItems: "center", gap: 9 },
  button: { padding: 14, borderRadius: 12 },
  error: { color: "#FCA5A5" },
  card: { backgroundColor: "#141D29", borderColor: "#283445", borderWidth: 1, borderRadius: 16, padding: 15, gap: 10 },
  teamName: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  meta: { color: "#9CA3AF" },
  subtleMeta: { color: "#64748B", fontSize: 11 },
  action: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
});
