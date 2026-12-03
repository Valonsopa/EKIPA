import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type {
  Activity,
  AvailabilityInvitation,
  AvailabilityMatch,
  AvailabilityPost,
  FriendRequest,
  Profile,
  SocialUser,
} from "../api";
import {
  acceptFriendRequest,
  cancelAvailabilityInvitation,
  closeAvailability,
  createAvailability,
  blockUser,
  cancelFriendRequest,
  declineFriendRequest,
  getMyProfile,
  inviteToAvailability,
  listBlockedUsers,
  listAvailability,
  listAvailabilityInvitations,
  listAvailabilityMatches,
  listFriendRequests,
  listFriends,
  logout,
  removeFriend,
  respondToAvailabilityInvitation,
  SessionExpiredError,
  unblockUser,
  updateMyActivities,
  updateMyProfile,
} from "../api";
import { EsportsPanel } from "../esports/EsportsPanel";
import { AccountSafetyPanel } from "../moderation/AccountSafetyPanel";
import { ReportButton } from "../moderation/ReportButton";
import { Avatar, PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, SportBadge } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  activities: Activity[];
  onLoggedOut: () => void;
  onSearch: (friends: SocialUser[]) => void;
  onMatches: (activitySlugs: string[], friends: SocialUser[]) => void;
  onCasualSquads: (activitySlugs: string[]) => void;
  onOfficialTeams: (activitySlugs: string[]) => void;
  onActivitiesChange: (activitySlugs: string[]) => void;
  onLocaleChange: (locale: Locale) => void;
};

const LOCALES: Locale[] = ["sq", "mk", "en"];
const VISIBILITIES: Profile["visibility"][] = ["PUBLIC", "FRIENDS", "PRIVATE"];
const AVAILABILITY_START_DELAYS = [0, 1, 24] as const;

export function ProfileScreen({
  locale,
  activities,
  onLoggedOut,
  onSearch,
  onMatches,
  onCasualSquads,
  onOfficialTeams,
  onActivitiesChange,
  onLocaleChange,
}: Props) {
  const copy = getCopy(locale);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState("");
  const [bio, setBio] = useState("");
  const [visibility, setVisibility] = useState<Profile["visibility"]>("PUBLIC");
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [socialLoading, setSocialLoading] = useState(true);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [socialBusy, setSocialBusy] = useState("");
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<SocialUser[]>([]);
  const [availabilityPosts, setAvailabilityPosts] = useState<AvailabilityPost[]>([]);
  const [availabilityMatches, setAvailabilityMatches] = useState<AvailabilityMatch[]>([]);
  const [availabilityMatchesLoaded, setAvailabilityMatchesLoaded] = useState(false);
  const [availabilityInvitations, setAvailabilityInvitations] = useState<AvailabilityInvitation[]>([]);
  const [availabilityActivity, setAvailabilityActivity] = useState("");
  const [availabilityMode, setAvailabilityMode] = useState<AvailabilityPost["mode"]>("INDIVIDUAL_LTP");
  const [availabilityVisibility, setAvailabilityVisibility] =
    useState<AvailabilityPost["visibility"]>("PUBLIC");
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const [availabilityPlatform, setAvailabilityPlatform] = useState("");
  const [availabilityStartDelay, setAvailabilityStartDelay] = useState<(typeof AVAILABILITY_START_DELAYS)[number]>(0);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [error, setError] = useState("");
  const [socialError, setSocialError] = useState("");
  const [availabilityError, setAvailabilityError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProfile() {
    setLoading(true);
    setError("");
    try {
      const result = await getMyProfile();
      setProfile(result);
      setDisplayName(result.displayName);
      setCity(result.city ?? "");
      setBio(result.bio ?? "");
      setVisibility(result.visibility);
      setSelectedActivities(result.activitySlugs);
      onActivitiesChange(result.activitySlugs);
      setAvailabilityActivity(result.activitySlugs[0] ?? "");
      onLocaleChange(result.locale);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadSocialGraph() {
    setSocialLoading(true);
    setSocialError("");
    try {
      const requests = await listFriendRequests();
      const friendList = await listFriends();
      const blockedList = await listBlockedUsers();
      setFriendRequests(requests);
      setFriends(friendList);
      setBlockedUsers(blockedList);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setSocialError(copy.socialError);
      }
    } finally {
      setSocialLoading(false);
    }
  }

  async function loadAvailability() {
    setAvailabilityLoading(true);
    setAvailabilityError("");
    try {
      const [posts, invitations] = await Promise.all([
        listAvailability(),
        listAvailabilityInvitations(),
      ]);
      setAvailabilityPosts(posts);
      setAvailabilityInvitations(invitations);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setAvailabilityError(copy.availabilityError);
      }
    } finally {
      setAvailabilityLoading(false);
    }
  }

  useEffect(() => {
    void (async () => {
      await loadProfile();
      await loadSocialGraph();
      await loadAvailability();
    })();
  }, []);

  async function runSocialAction(userId: string, action: () => Promise<void>, success: string) {
    setSocialBusy(userId);
    setSocialError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      await loadSocialGraph();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setSocialError(copy.socialError);
      }
    } finally {
      setSocialBusy("");
    }
  }

  function confirmBlock(user: SocialUser) {
    Alert.alert(copy.blockTitle, copy.blockConfirmation.replace("{name}", user.displayName), [
      { text: copy.cancel, style: "cancel" },
      {
        text: copy.blockUser,
        style: "destructive",
        onPress: () => void runSocialAction(user.id, () => blockUser(user.id), copy.socialUpdated),
      },
    ]);
  }

  function confirmRemoveFriend(user: SocialUser) {
    Alert.alert(copy.removeFriendTitle, copy.removeFriendConfirmation.replace("{name}", user.displayName), [
      { text: copy.cancel, style: "cancel" },
      {
        text: copy.removeFriend,
        style: "destructive",
        onPress: () => void runSocialAction(user.id, () => removeFriend(user.id), copy.socialUpdated),
      },
    ]);
  }

  async function publishAvailability() {
    setAvailabilityBusy(true);
    setAvailabilityError("");
    setNotice("");
    try {
      const availableFrom = new Date(Date.now() + availabilityStartDelay * 60 * 60 * 1000);
      const availableUntil = new Date(availableFrom.getTime() + 2 * 60 * 60 * 1000);
      await createAvailability({
        activitySlug: availabilityActivity,
        mode: availabilityMode,
        message: availabilityMessage,
        visibility: availabilityVisibility,
        expiresAt: new Date(availableUntil.getTime() + 2 * 60 * 60 * 1000).toISOString(),
        availableFrom: availableFrom.toISOString(),
        availableUntil: availableUntil.toISOString(),
        platform: availabilityPlatform.trim() || null,
      });
      setAvailabilityMessage("");
      setAvailabilityPlatform("");
      setAvailabilityMatches([]);
      setAvailabilityMatchesLoaded(false);
      setNotice(copy.availabilityCreated);
      await loadAvailability();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setAvailabilityError(copy.availabilityError);
      }
    } finally {
      setAvailabilityBusy(false);
    }
  }

  async function closeAvailabilityPost(postId: string) {
    setAvailabilityBusy(true);
    setAvailabilityError("");
    setNotice("");
    try {
      await closeAvailability(postId);
      setAvailabilityMatches([]);
      setAvailabilityMatchesLoaded(false);
      setNotice(copy.availabilityClosed);
      await loadAvailability();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setAvailabilityError(copy.availabilityError);
      }
    } finally {
      setAvailabilityBusy(false);
    }
  }

  async function findAvailabilityMatches() {
    setMatchingBusy(true);
    setAvailabilityError("");
    try {
      setAvailabilityMatches(await listAvailabilityMatches(availabilityActivity || undefined));
      setAvailabilityMatchesLoaded(true);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setAvailabilityError(copy.availabilityError);
      }
    } finally {
      setMatchingBusy(false);
    }
  }

  async function runAvailabilityInvitationAction(
    action: () => Promise<void | AvailabilityInvitation>,
    success: string,
  ) {
    setAvailabilityBusy(true);
    setAvailabilityError("");
    setNotice("");
    try {
      const result = await action();
      setNotice(result && result.status === "ACCEPTED" ? copy.invitationAlreadyAccepted : success);
      await loadAvailability();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setAvailabilityError(copy.availabilityError);
      }
    } finally {
      setAvailabilityBusy(false);
    }
  }

  async function saveProfile() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateMyProfile({
        displayName,
        city,
        bio,
        locale,
        visibility,
      });
      setProfile(result);
      setNotice(copy.saveSuccess);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveActivities() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateMyActivities(selectedActivities);
      setProfile(result);
      setSelectedActivities(result.activitySlugs);
      onActivitiesChange(result.activitySlugs);
      if (!result.activitySlugs.includes(availabilityActivity)) {
        setAvailabilityActivity(result.activitySlugs[0] ?? "");
      }
      setNotice(copy.saveSuccess);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      onLoggedOut();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#A78BFA" />
        <Text style={styles.bodyText}>{copy.profileLoading}</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bodyText}>{error || copy.profileError}</Text>
        <ActionButton label={copy.retry} onPress={() => void loadProfile()} disabled={busy} />
        <ActionButton label={copy.close} onPress={onLoggedOut} disabled={busy} secondary />
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()}>
          <Text style={styles.signOut}>{copy.logout}</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{copy.profileTitle}</Text>
      <AppCard style={styles.profileHero}>
        <View style={styles.profileIdentity}>
          <Avatar name={profile.displayName} locale={locale} size={58} />
          <View style={styles.profileDetails}>
            <Text style={styles.profileName}>{profile.displayName}</Text>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.city ? <Text style={styles.username}>{profile.city}</Text> : null}
          </View>
          {profile.emailVerified ? <SportBadge sportId="all" label={copy.emailVerified} /> : null}
        </View>
        <View style={styles.optionRow}>
          {activities
            .filter((activity) => profile.activitySlugs.includes(activity.slug))
            .map((activity) => (
              <SportBadge
                key={activity.slug}
                sportId={activity.slug}
                label={activity.name}
              />
            ))}
        </View>
      </AppCard>
      <Pressable accessibilityRole="button" onPress={() => onSearch(friends)} style={styles.searchLink}>
        <Text style={styles.searchLinkText}>{copy.explorePlayers}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => onMatches(profile.activitySlugs, friends)}
        style={styles.searchLink}
      >
        <Text style={styles.searchLinkText}>{copy.matchesTitle}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => onCasualSquads(profile.activitySlugs)}
        style={styles.searchLink}
      >
        <Text style={styles.searchLinkText}>{copy.casualSquadsTitle}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => onOfficialTeams(profile.activitySlugs)}
        style={styles.searchLink}
      >
        <Text style={styles.searchLinkText}>{copy.officialTeamsTitle}</Text>
      </Pressable>
      <TextInput
        onChangeText={setDisplayName}
        placeholder={copy.displayName}
        placeholderTextColor="#72796b"
        style={styles.input}
        value={displayName}
      />
      <TextInput
        onChangeText={setCity}
        placeholder={copy.city}
        placeholderTextColor="#72796b"
        style={styles.input}
        value={city}
      />
      <TextInput
        multiline
        onChangeText={setBio}
        placeholder={copy.bio}
        placeholderTextColor="#72796b"
        style={[styles.input, styles.bio]}
        value={bio}
      />

      <Text style={styles.label}>{copy.languageLabel}</Text>
      <View style={styles.optionRow}>
        {LOCALES.map((item) => (
          <OptionButton
            key={item}
            label={item.toUpperCase()}
            selected={locale === item}
            onPress={() => onLocaleChange(item)}
          />
        ))}
      </View>

      <Text style={styles.label}>{copy.visibility}</Text>
      <View style={styles.optionRow}>
        {VISIBILITIES.map((item) => (
          <OptionButton
            key={item}
            label={
              item === "PUBLIC"
                ? copy.public
                : item === "FRIENDS"
                  ? copy.friendsOnly
                  : copy.private
            }
            selected={visibility === item}
            onPress={() => setVisibility(item)}
          />
        ))}
      </View>

      <ActionButton label={busy ? copy.loading : copy.saveProfile} onPress={() => void saveProfile()} disabled={busy} />

      <Text style={styles.label}>{copy.activitiesTitle}</Text>
      <View style={styles.optionRow}>
        {activities.map((activity) => (
          <OptionButton
            key={activity.slug}
            label={activity.name}
            selected={selectedActivities.includes(activity.slug)}
            onPress={() =>
              setSelectedActivities((current) =>
                current.includes(activity.slug)
                  ? current.filter((slug) => slug !== activity.slug)
                  : [...current, activity.slug],
              )
            }
          />
        ))}
      </View>
      <ActionButton label={busy ? copy.loading : copy.saveSports} onPress={() => void saveActivities()} disabled={busy} />

      <Text style={styles.label}>{copy.activityRanksTitle}</Text>
      {selectedActivities.length === 0 ? (
        <Text style={styles.bodyText}>{copy.noAvailableActivities}</Text>
      ) : (
        <View style={styles.rankList}>
          {activities.filter((activity) => selectedActivities.includes(activity.slug)).map((activity) => (
            <View key={activity.slug} style={styles.rankRow}>
              <Text style={styles.rankActivity}>{activity.name}</Text>
              <Text style={styles.rankValue}>
                {profile.activityRanks.find((rank) => rank.activitySlug === activity.slug)?.rankCode ?? copy.unranked}
              </Text>
            </View>
          ))}
        </View>
      )}

      <EsportsPanel locale={locale} onSessionExpired={onLoggedOut} />
      <AccountSafetyPanel locale={locale} onSessionExpired={onLoggedOut} />

      <Text style={styles.label}>{copy.availabilityTitle}</Text>
      {selectedActivities.length === 0 ? (
        <Text style={styles.bodyText}>{copy.noAvailableActivities}</Text>
      ) : (
        <>
          <View style={styles.optionRow}>
            {activities.filter((activity) => selectedActivities.includes(activity.slug)).map((activity) => (
              <OptionButton
                key={activity.slug}
                label={activity.name}
                selected={availabilityActivity === activity.slug}
                onPress={() => {
                  setAvailabilityActivity(activity.slug);
                  setAvailabilityMatches([]);
                  setAvailabilityMatchesLoaded(false);
                }}
              />
            ))}
          </View>
          <View style={styles.optionRow}>
            <OptionButton
              label={copy.availabilityLtp}
              selected={availabilityMode === "INDIVIDUAL_LTP"}
              onPress={() => setAvailabilityMode("INDIVIDUAL_LTP")}
            />
            <OptionButton
              label={copy.availabilityLfg}
              selected={availabilityMode === "PLAYER_LFG"}
              onPress={() => setAvailabilityMode("PLAYER_LFG")}
            />
          </View>
          <TextInput
            maxLength={280}
            onChangeText={setAvailabilityMessage}
            placeholder={copy.availabilityMessagePlaceholder}
            placeholderTextColor="#72796b"
            style={styles.input}
            value={availabilityMessage}
          />
          <Text style={styles.label}>{copy.availabilityStart}</Text>
          <View style={styles.optionRow}>
            {AVAILABILITY_START_DELAYS.map((delay) => (
              <OptionButton
                key={delay}
                label={delay === 0
                  ? copy.availabilityStartNow
                  : delay === 1 ? copy.availabilityStartInHour : copy.availabilityStartIn24Hours}
                selected={availabilityStartDelay === delay}
                onPress={() => setAvailabilityStartDelay(delay)}
              />
            ))}
          </View>
          <TextInput
            maxLength={80}
            onChangeText={setAvailabilityPlatform}
            placeholder={copy.availabilityPlatform}
            placeholderTextColor="#72796b"
            style={styles.input}
            value={availabilityPlatform}
          />
          <View style={styles.optionRow}>
            {VISIBILITIES.map((item) => (
              <OptionButton
                key={item}
                label={item === "PUBLIC" ? copy.public : item === "FRIENDS" ? copy.friendsOnly : copy.private}
                selected={availabilityVisibility === item}
                onPress={() => setAvailabilityVisibility(item)}
              />
            ))}
          </View>
          <ActionButton
            label={availabilityBusy ? copy.loading : copy.postAvailability}
            onPress={() => void publishAvailability()}
            disabled={availabilityBusy || !availabilityActivity}
          />
        </>
      )}
      {availabilityLoading ? <ActivityIndicator color="#A78BFA" /> : null}
      {!availabilityLoading && availabilityPosts.length === 0
        ? <Text style={styles.bodyText}>{copy.noAvailabilityPosts}</Text>
        : null}
      {availabilityPosts.map((post) => {
        const activityName = activities.find((activity) => activity.slug === post.activitySlug)?.name
          ?? post.activitySlug;
        return (
          <View key={post.id} style={styles.socialCard}>
            <Text style={styles.socialName}>{post.displayName} · {activityName}</Text>
            <Text style={styles.socialUsername}>
              {post.mode === "PLAYER_LFG" ? copy.availabilityLfg : copy.availabilityLtp} · {post.status}
            </Text>
            {post.message ? <Text style={styles.bodyText}>{post.message}</Text> : null}
            <Text style={styles.socialUsername}>
              {copy.expiresAt}: {new Date(post.expiresAt).toLocaleString(locale)}
            </Text>
            {post.availableFrom && post.availableUntil ? (
              <Text style={styles.socialUsername}>
                {copy.availabilityWindow}: {new Date(post.availableFrom).toLocaleString(locale, { timeZone: "Europe/Skopje" })}
                {" – "}
                {new Date(post.availableUntil).toLocaleString(locale, { timeZone: "Europe/Skopje" })}
                {" "}{copy.timeZoneNote}
              </Text>
            ) : null}
            {post.platform ? <Text style={styles.socialUsername}>{copy.availabilityPlatform}: {post.platform}</Text> : null}
            {post.userId === profile.id && post.status === "OPEN" ? (
              <>
                <OptionButton
                  label={copy.closeAvailability}
                  selected={false}
                  disabled={availabilityBusy}
                  onPress={() => void closeAvailabilityPost(post.id)}
                />
                {friends.filter((friend) =>
                  !availabilityInvitations.some((invitation) =>
                    invitation.availabilityId === post.id
                    && invitation.inviteeUserId === friend.id
                    && (invitation.status === "PENDING" || invitation.status === "ACCEPTED"),
                  ),
                ).map((friend) => (
                  <OptionButton
                    key={`${post.id}-${friend.id}`}
                    label={copy.inviteFriend.replace("{name}", friend.displayName)}
                    selected={false}
                    disabled={availabilityBusy}
                    onPress={() => void runAvailabilityInvitationAction(
                      () => inviteToAvailability(post.id, friend.id),
                      copy.invitationSent,
                    )}
                  />
                ))}
              </>
            ) : null}
          </View>
        );
      })}
      <Text style={styles.subheading}>{copy.availabilityMatches}</Text>
      <ActionButton
        label={matchingBusy ? copy.loading : copy.findAvailabilityMatches}
        onPress={() => void findAvailabilityMatches()}
        disabled={matchingBusy || !availabilityActivity
          || !availabilityPosts.some((post) => post.userId === profile?.id && post.status === "OPEN")}
      />
      {availabilityMatchesLoaded && !matchingBusy && availabilityMatches.length === 0
        ? <Text style={styles.bodyText}>{copy.noAvailabilityMatches}</Text>
        : null}
      {availabilityMatches.map((match) => (
        <View key={match.id} style={styles.socialCard}>
          <Text style={styles.socialName}>{match.displayName}</Text>
          <Text style={styles.socialUsername}>
            {activities.find((activity) => activity.slug === match.activitySlug)?.name
              ?? match.activitySlug} · {match.mode === "PLAYER_LFG" ? copy.availabilityLfg : copy.availabilityLtp}
          </Text>
          {match.city ? <Text style={styles.bodyText}>{match.city}</Text> : null}
          {match.sameCity ? <Text style={styles.socialUsername}>{copy.sameCity}</Text> : null}
          {match.availableFrom && match.availableUntil ? (
            <Text style={styles.socialUsername}>
              {copy.availabilityWindow}: {new Date(match.availableFrom).toLocaleString(locale, { timeZone: "Europe/Skopje" })}
              {" – "}
              {new Date(match.availableUntil).toLocaleString(locale, { timeZone: "Europe/Skopje" })}
              {" "}{copy.timeZoneNote}
            </Text>
          ) : null}
          {match.platform ? <Text style={styles.socialUsername}>{copy.availabilityPlatform}: {match.platform}</Text> : null}
          {match.message ? <Text style={styles.bodyText}>{match.message}</Text> : null}
          <ReportButton locale={locale} targetType="POST" targetId={match.id} onSessionExpired={onLoggedOut} />
          {friends.some((friend) => friend.id === match.userId)
            && !availabilityInvitations.some((invitation) =>
              invitation.availabilityId === match.sourceAvailabilityId
              && invitation.inviteeUserId === match.userId
              && (invitation.status === "PENDING" || invitation.status === "ACCEPTED"),
            ) ? (
              <OptionButton
                label={copy.inviteFriend.replace(
                  "{name}",
                  friends.find((friend) => friend.id === match.userId)?.displayName ?? match.displayName,
                )}
                selected={false}
                disabled={availabilityBusy}
                onPress={() => void runAvailabilityInvitationAction(
                  () => inviteToAvailability(match.sourceAvailabilityId, match.userId),
                  copy.invitationSent,
                )}
              />
            ) : null}
        </View>
      ))}
      <Text style={styles.subheading}>{copy.availabilityInvitations}</Text>
      {availabilityInvitations.length === 0
        ? <Text style={styles.bodyText}>{copy.noAvailabilityInvitations}</Text>
        : null}
      {availabilityInvitations.map((invitation) => (
        <View key={invitation.id} style={styles.socialCard}>
          <Text style={styles.socialName}>
            {invitation.incoming
              ? invitation.ownerDisplayName
              : invitation.inviteeDisplayName}
          </Text>
          <Text style={styles.socialUsername}>
            {activities.find((activity) => activity.slug === invitation.activitySlug)?.name
              ?? invitation.activitySlug}
          </Text>
          {invitation.message ? <Text style={styles.bodyText}>{invitation.message}</Text> : null}
          <View style={styles.optionRow}>
            {invitation.status !== "PENDING" ? (
              <Text style={styles.socialUsername}>{invitation.status}</Text>
            ) : invitation.incoming ? (
              <>
                <OptionButton
                  label={copy.accept}
                  selected={false}
                  disabled={availabilityBusy}
                  onPress={() => void runAvailabilityInvitationAction(
                    () => respondToAvailabilityInvitation(invitation.id, "accept"),
                    copy.invitationAccepted,
                  )}
                />
                <OptionButton
                  label={copy.decline}
                  selected={false}
                  disabled={availabilityBusy}
                  onPress={() => void runAvailabilityInvitationAction(
                    () => respondToAvailabilityInvitation(invitation.id, "decline"),
                    copy.invitationDeclined,
                  )}
                />
              </>
            ) : (
              <OptionButton
                label={copy.cancelRequest}
                selected={false}
                disabled={availabilityBusy}
                onPress={() => void runAvailabilityInvitationAction(
                  () => cancelAvailabilityInvitation(invitation.id),
                  copy.invitationCancelled,
                )}
              />
            )}
          </View>
        </View>
      ))}
      {availabilityError ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>{availabilityError}</Text>
      ) : null}

      <Text style={styles.label}>{copy.friendsTitle}</Text>
      {socialLoading ? (
        <ActivityIndicator color="#A78BFA" />
      ) : (
        <>
          <Text style={styles.subheading}>{copy.friendRequests}</Text>
          {friendRequests.length === 0 ? <Text style={styles.bodyText}>{copy.noFriendRequests}</Text> : null}
          {friendRequests.map((request) => (
            <View key={request.userId} style={styles.socialCard}>
              <View style={styles.socialIdentity}>
                <Text style={styles.socialName}>{request.displayName}</Text>
                <Text style={styles.socialUsername}>@{request.username}</Text>
              </View>
              <View style={styles.optionRow}>
                {request.incoming ? (
                  <>
                    <OptionButton
                      label={copy.accept}
                      selected={false}
                      disabled={Boolean(socialBusy)}
                      onPress={() => void runSocialAction(
                        request.userId,
                        () => acceptFriendRequest(request.userId),
                        copy.socialUpdated,
                      )}
                    />
                    <OptionButton
                      label={copy.decline}
                      selected={false}
                      disabled={Boolean(socialBusy)}
                      onPress={() => void runSocialAction(
                        request.userId,
                        () => declineFriendRequest(request.userId),
                        copy.socialUpdated,
                      )}
                    />
                  </>
                ) : (
                  <OptionButton
                    label={copy.cancelRequest}
                    selected={false}
                    disabled={Boolean(socialBusy)}
                    onPress={() => void runSocialAction(
                      request.userId,
                      () => cancelFriendRequest(request.userId),
                      copy.socialUpdated,
                    )}
                  />
                )}
              </View>
            </View>
          ))}

          <Text style={styles.subheading}>{copy.friendsList}</Text>
          {friends.length === 0 ? <Text style={styles.bodyText}>{copy.noFriends}</Text> : null}
          {friends.map((friend) => (
            <View key={friend.id} style={styles.socialCard}>
              <View style={styles.socialIdentity}>
                <Text style={styles.socialName}>{friend.displayName}</Text>
                <Text style={styles.socialUsername}>@{friend.username}</Text>
              </View>
              <View style={styles.optionRow}>
                <OptionButton
                  label={copy.removeFriend}
                  selected={false}
                  disabled={Boolean(socialBusy)}
                  onPress={() => confirmRemoveFriend(friend)}
                />
                <OptionButton
                  label={copy.blockUser}
                  selected={false}
                  disabled={Boolean(socialBusy)}
                  onPress={() => confirmBlock(friend)}
                />
              </View>
            </View>
          ))}

          <Text style={styles.subheading}>{copy.blockedPlayers}</Text>
          {blockedUsers.length === 0 ? <Text style={styles.bodyText}>{copy.noBlockedPlayers}</Text> : null}
          {blockedUsers.map((user) => (
            <View key={user.id} style={styles.socialCard}>
              <View style={styles.socialIdentity}>
                <Text style={styles.socialName}>{user.displayName}</Text>
                <Text style={styles.socialUsername}>@{user.username}</Text>
              </View>
              <OptionButton
                label={copy.unblockUser}
                selected={false}
                disabled={Boolean(socialBusy)}
                onPress={() => void runSocialAction(user.id, () => unblockUser(user.id), copy.socialUpdated)}
              />
            </View>
          ))}
          <ActionButton label={copy.refreshSocial} onPress={() => void loadSocialGraph()} disabled={Boolean(socialBusy)} secondary />
        </>
      )}
      {socialError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{socialError}</Text> : null}
      {notice ? <Text style={styles.success}>{notice}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

function OptionButton({
  disabled = false,
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.option, selected && styles.optionSelected, disabled && styles.disabled]}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
  secondary = false,
}: {
  disabled: boolean;
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <PrimaryButton
      label={label}
      onPress={onPress}
      disabled={disabled}
      secondary={secondary}
      accentOverride="#A78BFA"
      style={styles.submit}
    />
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", flexGrow: 1, backgroundColor: "transparent", paddingHorizontal: 20, paddingTop: 26, paddingBottom: 40 },
  centered: { flex: 1, backgroundColor: "transparent", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  signOut: { color: "#A78BFA", fontSize: 13, fontWeight: "700" },
  title: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", marginTop: 25, marginBottom: 14 },
  profileHero: { gap: 15, marginBottom: 10 },
  profileIdentity: { flexDirection: "row", alignItems: "center", gap: 13 },
  profileDetails: { flex: 1 },
  profileName: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  searchLink: { alignSelf: "flex-start", marginTop: 9, paddingVertical: 6, minHeight: 40, justifyContent: "center" },
  searchLinkText: { color: "#A78BFA", fontSize: 13, fontWeight: "700" },
  identity: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8, marginBottom: 24 },
  username: { color: "#9CA3AF", fontSize: 13 },
  verified: { color: "#4ADE80", fontSize: 11, fontWeight: "700" },
  input: {
    minHeight: 48,
    backgroundColor: "#141D29",
    borderColor: "#344153",
    borderWidth: 1,
    borderRadius: 13,
    color: "#FFFFFF",
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginBottom: 10,
  },
  bio: { minHeight: 88, textAlignVertical: "top" },
  label: { color: "#D1D5DB", fontSize: 14, fontWeight: "700", marginTop: 21, marginBottom: 11 },
  subheading: { color: "#A78BFA", fontSize: 13, fontWeight: "700", marginTop: 14, marginBottom: 8 },
  socialCard: { backgroundColor: "#141D29", borderColor: "#283445", borderWidth: 1, borderRadius: 14, padding: 13, marginBottom: 9, gap: 10 },
  socialIdentity: { gap: 3 },
  socialName: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  socialUsername: { color: "#9CA3AF", fontSize: 12 },
  optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rankList: { gap: 8 },
  rankRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#141D29",
    borderColor: "#344153",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  rankActivity: { color: "#D1D5DB", fontSize: 13, fontWeight: "600" },
  rankValue: { color: "#FACC15", fontSize: 13, fontWeight: "700" },
  option: { minHeight: 40, justifyContent: "center", backgroundColor: "#141D29", borderColor: "#344153", borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  optionSelected: { backgroundColor: "#A78BFA", borderColor: "#A78BFA" },
  optionText: { color: "#D1D5DB", fontSize: 12, fontWeight: "600" },
  optionTextSelected: { color: "#080D16" },
  submit: { marginTop: 16 },
  disabled: { opacity: 0.55 },
  success: { color: "#4ADE80", fontSize: 13, marginTop: 14 },
  error: { color: "#FCA5A5", fontSize: 13, marginTop: 14 },
  bodyText: { color: "#9CA3AF", fontSize: 14, textAlign: "center" },
});
