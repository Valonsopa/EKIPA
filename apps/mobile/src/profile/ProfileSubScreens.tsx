/**
 * The screens behind the Profile tab rows: edit profile, my sports, looking to play, friends, settings, esports and
 * account safety. Each one is a full Screen with a back button to the real parent.
 */
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  acceptFriendRequest,
  blockUser,
  cancelAvailabilityInvitation,
  cancelFriendRequest,
  closeAvailability,
  createAvailability,
  declineFriendRequest,
  inviteToAvailability,
  listAvailability,
  listAvailabilityInvitations,
  listAvailabilityMatches,
  listBlockedUsers,
  listFriendRequests,
  listFriends,
  removeFriend,
  respondToAvailabilityInvitation,
  SessionExpiredError,
  unblockUser,
  fetchSocialSettings,
  saveSocialSettings,
  updateMyActivities,
  updateMyProfile,
  type AvailabilityInvitation,
  type AvailabilityMatch,
  type AvailabilityPost,
  type FriendRequest,
  type Profile,
  type SocialUser,
} from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { EsportsPanel } from "../esports/EsportsPanel";
import { describeError } from "../i18n/errorMessages";
import { PILOT_CITY_COUNTRY, cityIdOf, cityName, type CityId } from "../lib/cities";
import { LocationFields, type LocationValue } from "./LocationFields";
import { formatDateTime, formatTime } from "../lib/time";
import { AccountSafetyPanel } from "../moderation/AccountSafetyPanel";
import { ReportButton } from "../moderation/ReportButton";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  PlayerRow,
  RowGroup,
  Screen,
  SectionHeader,
  SegmentedControl,
  StatusBadge,
  TextField,
  color,
  fill,
  space,
  useToast,
  type BadgeStatus,
} from "../theme";

export const DISPLAY_NAME_MAX = 80;
/** Same limit as the server column and API (decision D6, proposed). */
export const BIO_MAX = 280;
const MESSAGE_MAX = 280;
const PLATFORM_MAX = 80;
const WINDOW_HOURS = 2;
const START_DELAYS = [0, 1, 24] as const;
type Visibility = Profile["visibility"];
const VISIBILITIES: Visibility[] = ["PUBLIC", "FRIENDS", "PRIVATE"];
const LOCALES: Locale[] = ["sq", "mk", "en"];

function visibilityLabel(locale: Locale, value: Visibility): string {
  const copy = getCopy(locale);
  return value === "PUBLIC" ? copy.public : value === "FRIENDS" ? copy.friendsOnly : copy.private;
}

/** Shared failure handling: 401 signs out, everything else becomes one translated message. */
function useFailure() {
  const { locale, onSessionExpired } = useApp();
  return useCallback(
    (reason: unknown, fallback: string, show: (message: string) => void) => {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else show(describeError(reason, getCopy(locale), fallback).message);
    },
    [locale, onSessionExpired],
  );
}

/* ------------------------------------------------------------------ Edit profile */

export function ProfileEditScreen() {
  const { locale, me, refreshMe, city: homeCity, setCity: setHomeCity, back } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const toast = useToast();
  const fail = useFailure();
  const [displayName, setDisplayName] = useState(me?.displayName ?? "");
  // The profile city, else the city chosen on Home (the same place the person plays in).
  const [city, setCity] = useState<CityId | null>(cityIdOf(me?.city) ?? homeCity);
  const [place, setPlace] = useState<LocationValue>({
    countryCode: me?.countryCode ?? (me?.city ? null : homeCity ? PILOT_CITY_COUNTRY[homeCity] : null),
    cityId: me?.cityId ?? (me?.city ? null : homeCity),
    cityText: me?.city ?? (homeCity ? cityName(locale, homeCity) : ""),
    showFlag: me?.showFlag ?? false,
  });
  const [bio, setBio] = useState(me?.bio ?? "");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!displayName.trim()) {
      setNameError(t.displayNameRequired);
      return;
    }
    setNameError(undefined);
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      const catalogCity = place.cityId ? { cityId: place.cityId } : place.cityText.trim() ? { city: place.cityText.trim() } : {};
      await updateMyProfile({
        displayName: displayName.trim(),
        ...(place.countryCode ? { countryCode: place.countryCode } : {}),
        ...catalogCity,
        showFlag: place.showFlag,
        bio: bio.trim(),
      });
      const homeId = cityIdOf(place.cityId) ?? cityIdOf(place.cityText) ?? city;
      if (homeId) setHomeCity(homeId);
      await refreshMe();
      toast.show(t.saved);
      back();
    } catch (reason) {
      fail(reason, copy.profileError, setError);
      if (!(reason instanceof SessionExpiredError)) setFieldErrors({ ...describeError(reason, copy, copy.profileError).fieldErrors });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      header={{ title: copy.nav.profileEdit, back: useBack() }}
      bottom="safeArea"
      keyboardAvoiding
      footer={<Button label={copy.saveProfile} loading={busy} onPress={() => void save()} testID="profile-save" />}
      testID="profile-edit"
    >
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <TextField
          label={copy.displayName}
          locale={locale}
          value={displayName}
          onChangeText={(value) => {
            setDisplayName(value);
            if (nameError) setNameError(undefined);
          }}
          helper={t.displayNameHelper}
          error={nameError ?? fieldErrors.displayName}
          maxLength={DISPLAY_NAME_MAX}
          testID="profile-display-name"
        />
        <LocationFields locale={locale} value={place} onChange={setPlace} />
        <TextField
          label={copy.bio}
          locale={locale}
          optional
          value={bio}
          onChangeText={setBio}
          helper={t.bioHelper}
          error={fieldErrors.bio}
          maxLength={BIO_MAX}
          showCounter="always"
          multiline
          testID="profile-bio"
        />
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------ My sports */

export function ProfileSportsScreen() {
  const { locale, me, activities, refreshMe, back } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const toast = useToast();
  const fail = useFailure();
  const [selected, setSelected] = useState<string[]>(me?.activitySlugs ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateMyActivities(selected);
      await refreshMe();
      toast.show(t.saved);
      back();
    } catch (reason) {
      fail(reason, copy.profileError, setError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      header={{ title: copy.nav.profileSports, back: useBack() }}
      bottom="safeArea"
      footer={<Button label={copy.saveSports} loading={busy} onPress={() => void save()} testID="sports-save" />}
      testID="profile-sports"
    >
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <AppText color="textSecondary">{t.sportsHelper}</AppText>
        <ChipRow
          options={activities.map((activity) => ({ value: activity.slug, label: activity.name }))}
          selected={selected}
          onToggle={(slug) => setSelected((current) => (current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug]))}
          accessibilityLabel={copy.nav.profileSports}
          locale={locale}
          mode="wrap"
          testID="sports-chips"
        />
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------ Looking to play */

function postStatus(locale: Locale, status: AvailabilityPost["status"]): { status: BadgeStatus; label: string } {
  const t = getCopy(locale).profileUi;
  if (status === "OPEN") return { status: "open", label: t.statusOpen };
  if (status === "CLOSED") return { status: "finished", label: t.statusClosed };
  return { status: "cancelled", label: t.statusExpired };
}

function inviteStatus(locale: Locale, status: AvailabilityInvitation["status"]): { status: BadgeStatus; label: string } {
  const t = getCopy(locale).profileUi;
  switch (status) {
    case "PENDING":
      return { status: "pending", label: t.inviteWaiting };
    case "ACCEPTED":
      return { status: "confirmed", label: t.inviteAccepted };
    case "DECLINED":
      return { status: "cancelled", label: t.inviteDeclined };
    default:
      return { status: "cancelled", label: t.inviteCancelled };
  }
}

function windowText(locale: Locale, from: string | null, until: string | null): string | null {
  if (!from || !until) return null;
  return `${formatDateTime(locale, from)}–${formatTime(locale, until)}`;
}

export function LookingToPlayScreen() {
  const { locale, me, activities, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const toast = useToast();
  const fail = useFailure();
  const mySports = me?.activitySlugs ?? [];
  const [sport, setSport] = useState<string | null>(mySports[0] ?? null);
  const [mode, setMode] = useState<AvailabilityPost["mode"]>("INDIVIDUAL_LTP");
  const [visibility, setVisibility] = useState<Visibility>("PUBLIC");
  const [delay, setDelay] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [platform, setPlatform] = useState("");
  const [posts, setPosts] = useState<AvailabilityPost[] | null>(null);
  const [invitations, setInvitations] = useState<AvailabilityInvitation[]>([]);
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [matches, setMatches] = useState<AvailabilityMatch[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reportingMatch, setReportingMatch] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [loadedPosts, loadedInvitations, loadedFriends] = await Promise.all([
        listAvailability(),
        listAvailabilityInvitations(),
        listFriends(),
      ]);
      setPosts(loadedPosts);
      setInvitations(loadedInvitations);
      setFriends(loadedFriends);
    } catch (reason) {
      fail(reason, copy.availabilityError, setLoadError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fail, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(key: string, action: () => Promise<unknown>, success: string, after?: () => void) {
    setBusy(key);
    setError(null);
    try {
      const result = await action();
      const already = typeof result === "object" && result !== null && "status" in result && (result as AvailabilityInvitation).status === "ACCEPTED" && key.startsWith("invite-");
      toast.show(already ? copy.invitationAlreadyAccepted : success);
      after?.();
      await load();
    } catch (reason) {
      fail(reason, copy.availabilityError, setError);
    } finally {
      setBusy(null);
    }
  }

  function publish() {
    if (!sport) return;
    const from = new Date(Date.now() + delay * 3_600_000);
    const until = new Date(from.getTime() + WINDOW_HOURS * 3_600_000);
    void run(
      "publish",
      () =>
        createAvailability({
          activitySlug: sport,
          mode,
          message: message.trim(),
          visibility,
          expiresAt: new Date(until.getTime() + WINDOW_HOURS * 3_600_000).toISOString(),
          availableFrom: from.toISOString(),
          availableUntil: until.toISOString(),
          platform: platform.trim() || null,
        }),
      copy.availabilityCreated,
      () => {
        setMessage("");
        setPlatform("");
        setMatches(null);
      },
    );
  }

  async function findMatches() {
    setBusy("find");
    setError(null);
    try {
      setMatches(await listAvailabilityMatches(sport ?? undefined));
    } catch (reason) {
      fail(reason, copy.availabilityError, setError);
    } finally {
      setBusy(null);
    }
  }

  const invited = (postId: string, userId: string) =>
    invitations.some((item) => item.availabilityId === postId && item.inviteeUserId === userId && (item.status === "PENDING" || item.status === "ACCEPTED"));
  const myOpen = (posts ?? []).filter((post) => post.userId === me?.id && post.status === "OPEN");

  return (
    <Screen header={{ title: copy.nav.lookingToPlay, back: useBack() }} bottom="safeArea" keyboardAvoiding testID="looking-to-play">
      <View style={styles.sections}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}

        <View style={styles.stack}>
          <SectionHeader title={t.postTitle} />
          {mySports.length === 0 || !sport ? (
            <EmptyState title={t.noSports} icon="people" action={{ label: t.addSports, onPress: () => push({ name: "profileSports" }) }} />
          ) : (
            <>
              {mySports.length > 1 ? (
                <>
                  <AppText variant="label">{t.sportLabel}</AppText>
                  <ChipRow
                    options={mySports.map((slug) => ({ value: slug, label: activityName(activities, slug) }))}
                    selected={sport}
                    onToggle={(value) => {
                      setSport(value);
                      setMatches(null);
                    }}
                    accessibilityLabel={t.sportLabel}
                    locale={locale}
                  />
                </>
              ) : null}
              <AppText variant="label">{t.modeLabel}</AppText>
              <SegmentedControl
                segments={[
                  { value: "INDIVIDUAL_LTP", label: copy.availabilityLtp },
                  { value: "PLAYER_LFG", label: copy.availabilityLfg },
                ]}
                value={mode}
                onChange={setMode}
                accessibilityLabel={t.modeLabel}
              />
              <AppText variant="label">{copy.availabilityStart}</AppText>
              <ChipRow
                options={START_DELAYS.map((value) => ({
                  value: String(value),
                  label: value === 0 ? copy.availabilityStartNow : value === 1 ? copy.availabilityStartInHour : copy.availabilityStartIn24Hours,
                }))}
                selected={String(delay)}
                onToggle={(value) => setDelay(Number(value))}
                accessibilityLabel={copy.availabilityStart}
                locale={locale}
              />
              <TextField
                label={t.messageLabel}
                locale={locale}
                optional
                value={message}
                onChangeText={setMessage}
                placeholder={copy.availabilityMessagePlaceholder}
                helper={t.messageHelper}
                maxLength={MESSAGE_MAX}
                testID="ltp-message"
              />
              <TextField
                label={t.platformLabel}
                locale={locale}
                optional
                value={platform}
                onChangeText={setPlatform}
                helper={t.platformHelper}
                maxLength={PLATFORM_MAX}
                testID="ltp-platform"
              />
              <AppText variant="label">{t.visibilityLabel}</AppText>
              <ChipRow
                options={VISIBILITIES.map((value) => ({ value, label: visibilityLabel(locale, value) }))}
                selected={visibility}
                onToggle={setVisibility}
                accessibilityLabel={t.visibilityLabel}
                locale={locale}
              />
              <Button label={copy.postAvailability} loading={busy === "publish"} onPress={publish} testID="ltp-publish" />
            </>
          )}
        </View>

        <View>
          <SectionHeader title={t.myPosts} />
          {loadError ? (
            <ErrorState locale={locale} message={loadError} onRetry={() => void load()} />
          ) : posts === null ? (
            <LoadingState locale={locale} rows={2} />
          ) : posts.length === 0 ? (
            <AppText color="textSecondary">{copy.noAvailabilityPosts}</AppText>
          ) : (
            <RowGroup>
              {posts.map((post) => {
                const badge = postStatus(locale, post.status);
                const mine = post.userId === me?.id && post.status === "OPEN";
                return (
                  <View key={post.id} style={styles.card}>
                    <ListRow
                      title={`${post.displayName} · ${activityName(activities, post.activitySlug)}`}
                      subtitle={[post.mode === "PLAYER_LFG" ? copy.availabilityLfg : copy.availabilityLtp, windowText(locale, post.availableFrom, post.availableUntil), post.platform]
                        .filter(Boolean)
                        .join(" · ")}
                      meta={post.message ?? undefined}
                      trailing={<StatusBadge status={badge.status} locale={locale} label={badge.label} />}
                      divider={!mine}
                    />
                    {mine ? (
                      <View style={[styles.inset, styles.revealed]}>
                        {friends
                          .filter((friend) => !invited(post.id, friend.id))
                          .map((friend) => (
                            <Button
                              key={friend.id}
                              size="sm"
                              variant="secondary"
                              label={fill(copy.inviteFriend, { name: friend.displayName })}
                              loading={busy === `invite-${post.id}-${friend.id}`}
                              onPress={() => void run(`invite-${post.id}-${friend.id}`, () => inviteToAvailability(post.id, friend.id), copy.invitationSent)}
                            />
                          ))}
                        <Button
                          size="sm"
                          variant="tertiary"
                          label={copy.closeAvailability}
                          loading={busy === `close-${post.id}`}
                          onPress={() => void run(`close-${post.id}`, () => closeAvailability(post.id), copy.availabilityClosed, () => setMatches(null))}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </RowGroup>
          )}
        </View>

        <View style={styles.stack}>
          <SectionHeader title={copy.availabilityMatches} />
          <Button
            variant="secondary"
            label={copy.findAvailabilityMatches}
            loading={busy === "find"}
            disabled={myOpen.length === 0}
            disabledReason={copy.noAvailabilityMatches}
            onPress={() => void findMatches()}
            testID="ltp-find"
          />
          {matches !== null && matches.length === 0 ? <AppText color="textSecondary">{copy.noAvailabilityMatches}</AppText> : null}
          <RowGroup>
            {(matches ?? []).map((match) => {
              const friend = friends.find((item) => item.id === match.userId);
              return (
                <View key={match.id}>
                  <PlayerRow
                    locale={locale}
                    displayName={match.displayName}
                    username={match.username}
                    city={match.city ?? undefined}
                    detail={[
                      activityName(activities, match.activitySlug),
                      match.mode === "PLAYER_LFG" ? copy.availabilityLfg : copy.availabilityLtp,
                      match.sameCity ? copy.sameCity : null,
                      windowText(locale, match.availableFrom, match.availableUntil),
                      match.message,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trailing={
                      friend && !invited(match.sourceAvailabilityId, match.userId) ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          fullWidth={false}
                          label={fill(copy.inviteFriend, { name: friend.displayName })}
                          loading={busy === `invite-${match.id}`}
                          onPress={() => void run(`invite-${match.id}`, () => inviteToAvailability(match.sourceAvailabilityId, match.userId), copy.invitationSent)}
                        />
                      ) : undefined
                    }
                    onMore={() => setReportingMatch((current) => (current === match.id ? null : match.id))}
                  />
                  <ReportButton
                    locale={locale}
                    targetType="POST"
                    targetId={match.id}
                    onSessionExpired={onSessionExpired}
                    open={reportingMatch === match.id}
                    onOpenChange={(open) => setReportingMatch(open ? match.id : null)}
                  />
                </View>
              );
            })}
          </RowGroup>
        </View>

        <View>
          <SectionHeader title={copy.availabilityInvitations} />
          {invitations.length === 0 ? <AppText color="textSecondary">{copy.noAvailabilityInvitations}</AppText> : null}
          <RowGroup>
            {invitations.map((invitation) => {
              const badge = inviteStatus(locale, invitation.status);
              const pending = invitation.status === "PENDING";
              return (
                <ListRow
                  key={invitation.id}
                  title={invitation.incoming ? invitation.ownerDisplayName : invitation.inviteeDisplayName}
                  subtitle={activityName(activities, invitation.activitySlug)}
                  meta={invitation.message ?? undefined}
                  trailing={
                    pending && invitation.incoming ? (
                      <View style={styles.rowActions}>
                        <Button
                          size="sm"
                          fullWidth={false}
                          label={copy.accept}
                          accessibilityLabel={`${copy.accept}, ${invitation.ownerDisplayName}`}
                          loading={busy === `accept-${invitation.id}`}
                          onPress={() => void run(`accept-${invitation.id}`, () => respondToAvailabilityInvitation(invitation.id, "accept"), copy.invitationAccepted)}
                        />
                        <Button
                          size="sm"
                          variant="tertiary"
                          fullWidth={false}
                          label={copy.decline}
                          onPress={() => void run(`decline-${invitation.id}`, () => respondToAvailabilityInvitation(invitation.id, "decline"), copy.invitationDeclined)}
                        />
                      </View>
                    ) : pending ? (
                      <Button
                        size="sm"
                        variant="tertiary"
                        fullWidth={false}
                        label={copy.cancelRequest}
                        loading={busy === `cancel-${invitation.id}`}
                        onPress={() => void run(`cancel-${invitation.id}`, () => cancelAvailabilityInvitation(invitation.id), copy.invitationCancelled)}
                      />
                    ) : (
                      <StatusBadge status={badge.status} locale={locale} label={badge.label} />
                    )
                  }
                />
              );
            })}
          </RowGroup>
        </View>
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------ Friends */

type PendingConfirm = { kind: "block" | "remove"; user: SocialUser } | null;

export function FriendsScreen() {
  const { locale, push } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const toast = useToast();
  const fail = useFailure();
  const [requests, setRequests] = useState<FriendRequest[] | null>(null);
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [blocked, setBlocked] = useState<SocialUser[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [openFriend, setOpenFriend] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PendingConfirm>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [loadedRequests, loadedFriends, loadedBlocked] = await Promise.all([listFriendRequests(), listFriends(), listBlockedUsers()]);
      setRequests(loadedRequests);
      setFriends(loadedFriends);
      setBlocked(loadedBlocked);
    } catch (reason) {
      fail(reason, copy.socialError, setLoadError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fail, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(userId: string, action: () => Promise<void>) {
    setBusy(userId);
    setError(null);
    try {
      await action();
      toast.show(copy.socialUpdated);
      await load();
    } catch (reason) {
      fail(reason, copy.socialError, setError);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen
      header={{ title: copy.nav.friends, back: useBack(), rightAction: { kind: "text", label: copy.explorePlayers, onPress: () => push({ name: "search" }) } }}
      bottom="safeArea"
      testID="friends-screen"
    >
      {loadError ? (
        <ErrorState locale={locale} message={loadError} onRetry={() => void load()} />
      ) : requests === null ? (
        <LoadingState locale={locale} rows={4} />
      ) : (
        <View style={styles.sections}>
          {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
          <View>
            <SectionHeader title={copy.friendRequests} />
            {requests.length === 0 ? <AppText color="textSecondary">{copy.noFriendRequests}</AppText> : null}
            <RowGroup>
              {requests.map((request) => (
                <PlayerRow
                  key={request.userId}
                  locale={locale}
                  displayName={request.displayName}
                  username={request.username}
                  trailing={
                    request.incoming ? (
                      <View style={styles.rowActions}>
                        <Button size="sm" variant="secondary" fullWidth={false} label={copy.accept} accessibilityLabel={`${copy.accept}, ${request.displayName}`} loading={busy === request.userId} onPress={() => void run(request.userId, () => acceptFriendRequest(request.userId))} />
                        <Button size="sm" variant="tertiary" fullWidth={false} label={copy.decline} accessibilityLabel={`${copy.decline}, ${request.displayName}`} onPress={() => void run(request.userId, () => declineFriendRequest(request.userId))} />
                      </View>
                    ) : (
                      <Button size="sm" variant="tertiary" fullWidth={false} label={copy.cancelRequest} accessibilityLabel={`${copy.cancelRequest}, ${request.displayName}`} loading={busy === request.userId} onPress={() => void run(request.userId, () => cancelFriendRequest(request.userId))} />
                    )
                  }
                />
              ))}
            </RowGroup>
          </View>

          <View>
            <SectionHeader title={copy.friendsList} />
            {friends.length === 0 ? (
              <EmptyState title={copy.noFriends} icon="people" action={{ label: copy.explorePlayers, onPress: () => push({ name: "search" }) }} />
            ) : null}
            <RowGroup>
              {friends.map((friend) => (
                <View key={friend.id}>
                  <PlayerRow
                    locale={locale}
                    displayName={friend.displayName}
                    username={friend.username}
                    onMore={() => setOpenFriend((current) => (current === friend.id ? null : friend.id))}
                    testID={`friend-${friend.id}`}
                  />
                  {/* Remove and block sit behind the row's overflow button, never as buttons under every row (spec 6.6). */}
                  {openFriend === friend.id ? (
                    <View style={[styles.inset, styles.rowActions, styles.revealed]}>
                      <Button size="sm" variant="secondary" fullWidth={false} label={copy.removeFriend} accessibilityLabel={`${copy.removeFriend}, ${friend.displayName}`} loading={busy === friend.id} onPress={() => setConfirm({ kind: "remove", user: friend })} />
                      <Button size="sm" variant="destructiveSecondary" fullWidth={false} icon="block" label={copy.blockUser} accessibilityLabel={`${copy.blockUser}, ${friend.displayName}`} onPress={() => setConfirm({ kind: "block", user: friend })} />
                    </View>
                  ) : null}
                </View>
              ))}
            </RowGroup>
          </View>

          <View>
            <SectionHeader title={copy.blockedPlayers} />
            {blocked.length === 0 ? <AppText color="textSecondary">{copy.noBlockedPlayers}</AppText> : null}
            <RowGroup>
              {blocked.map((user) => (
                <PlayerRow
                  key={user.id}
                  locale={locale}
                  displayName={user.displayName}
                  username={user.username}
                  trailing={<Button size="sm" variant="secondary" fullWidth={false} label={copy.unblockUser} accessibilityLabel={`${copy.unblockUser}, ${user.displayName}`} loading={busy === user.id} onPress={() => void run(user.id, () => unblockUser(user.id))} />}
                />
              ))}
            </RowGroup>
          </View>
        </View>
      )}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.kind === "block" ? copy.blockTitle : copy.removeFriendTitle}
        body={confirm ? fill(confirm.kind === "block" ? copy.blockConfirmation : copy.removeFriendConfirmation, { name: confirm.user.displayName }) : ""}
        confirmLabel={confirm?.kind === "block" ? copy.blockUser : copy.removeFriend}
        cancelLabel={t.keep}
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const pending = confirm;
          setConfirm(null);
          if (!pending) return;
          void run(pending.user.id, () => (pending.kind === "block" ? blockUser(pending.user.id) : removeFriend(pending.user.id)));
        }}
        testID="friends-confirm"
      />
    </Screen>
  );
}

/* ------------------------------------------------------------------ Settings */

export function SettingsScreen() {
  const { locale, setLocale, me, refreshMe, push } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const h = t.settingsHub;
  const toast = useToast();
  const [requestsOpen, setRequestsOpen] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    fetchSocialSettings()
      .then((value) => live && setRequestsOpen(value.friendRequestsOpen))
      .catch(() => live && setRequestsOpen(null));
    return () => {
      live = false;
    };
  }, []);

  async function changeRequests(next: boolean) {
    const previous = requestsOpen;
    setRequestsOpen(next);
    try {
      await saveSocialSettings({ friendRequestsOpen: next });
      toast.show(t.saved);
    } catch (reason) {
      setRequestsOpen(previous);
      fail(reason, copy.profileError, setError);
    }
  }
  const fail = useFailure();
  const [visibility, setVisibility] = useState<Visibility>(me?.visibility ?? "PUBLIC");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function changeLocale(next: Locale) {
    setLocale(next);
    try {
      await updateMyProfile({ locale: next });
    } catch (reason) {
      // The phone keeps the new language even when the server copy fails; say so.
      fail(reason, getCopy(next).profileError, setError);
    }
  }

  async function changeVisibility(next: Visibility) {
    const previous = visibility;
    setVisibility(next);
    setBusy(true);
    setError(null);
    try {
      await updateMyProfile({ visibility: next });
      await refreshMe();
      toast.show(t.saved);
    } catch (reason) {
      setVisibility(previous);
      fail(reason, copy.profileError, setError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen header={{ title: copy.nav.settings, back: useBack() }} bottom="safeArea" testID="settings-screen">
      <View style={styles.sections}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <View style={styles.stack}>
          <SectionHeader title={h.accountSection} />
          <RowGroup>
            <ListRow title={h.editProfile} onPress={() => push({ name: "profileEdit" })} testID="settings-edit-profile" />
            <ListRow title={copy.nav.notifications} subtitle={h.notificationsRow} onPress={() => push({ name: "notifications" })} testID="settings-notifications" />
            <ListRow title={copy.nav.safety} subtitle={copy.profileUi.safetySubtitle} onPress={() => push({ name: "safety" })} testID="settings-safety" />
          </RowGroup>
        </View>
        <View style={styles.stack}>
          <SectionHeader title={copy.nav.languageTitle} />
          <SegmentedControl
            segments={LOCALES.map((value) => ({ value, label: copy.nav.languageEndonyms[value] }))}
            value={locale}
            onChange={(value) => void changeLocale(value)}
            accessibilityLabel={copy.nav.languageTitle}
            testID="settings-language"
          />
        </View>
        <View style={styles.stack}>
          <SectionHeader title={copy.visibility} />
          <ChipRow
            options={VISIBILITIES.map((value) => ({ value, label: visibilityLabel(locale, value) }))}
            selected={visibility}
            onToggle={(value) => {
              if (!busy && value !== visibility) void changeVisibility(value);
            }}
            accessibilityLabel={copy.visibility}
            locale={locale}
            testID="settings-visibility"
          />
          <AppText variant="caption" color="textSecondary">
            {t.visibilityHelper}
          </AppText>
        </View>
        {requestsOpen !== null ? (
          <View style={styles.stack}>
            <SectionHeader title={h.friendRequests} />
            <ChipRow
              options={[
                { value: "open", label: h.friendRequestsOn },
                { value: "closed", label: h.friendRequestsOff },
              ]}
              selected={requestsOpen ? "open" : "closed"}
              onToggle={(value) => {
                const next = value === "open";
                if (next !== requestsOpen) void changeRequests(next);
              }}
              accessibilityLabel={h.friendRequests}
              locale={locale}
              testID="settings-friend-requests"
            />
            <AppText variant="caption" color="textSecondary">
              {h.friendRequestsHelper}
            </AppText>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------ Esports and safety */

export function EsportsScreen() {
  const { locale, onSessionExpired } = useApp();
  return (
    <Screen header={{ title: getCopy(locale).nav.esports, back: useBack() }} bottom="safeArea" testID="esports-screen">
      <EsportsPanel locale={locale} onSessionExpired={onSessionExpired} />
    </Screen>
  );
}

export function SafetyScreen() {
  const { locale, onSessionExpired } = useApp();
  return (
    <Screen header={{ title: getCopy(locale).nav.safety, back: useBack() }} bottom="safeArea" keyboardAvoiding testID="safety-screen">
      <AccountSafetyPanel locale={locale} onSessionExpired={onSessionExpired} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[3] },
  card: { paddingBottom: space[2] },
  inset: { paddingHorizontal: space[4], paddingVertical: space[2], gap: space[2] },
  rowActions: { flexDirection: "row", flexWrap: "wrap", gap: space[1] },
  /** Actions revealed by a row's overflow button: same white block as the row above. */
  revealed: { backgroundColor: color.surface, paddingBottom: space[3] },
});
