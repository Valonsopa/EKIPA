import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, RefreshControl, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  acceptWaitlistOffer,
  cancelMatch,
  checkInMatchParticipant,
  declineWaitlistOffer,
  getMatch,
  inviteToMatch,
  joinMatch,
  leaveMatch,
  listFriends,
  listMatchParticipants,
  ApiError,
  SessionExpiredError,
  submitCasualMatchResult,
  waitlistForMatch,
  type Match,
  type MatchParticipant,
  type SocialUser,
  openConversation,
} from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { describeError } from "../i18n/errorMessages";
import { dayLabel, formatLongDate, formatTime, localeTag } from "../lib/time";
import { ReportButton } from "../moderation/ReportButton";
import { isJoined, matchPlace, matchState, openDirections, shareMatch } from "./matchFormat";
import {
  AppText,
  Banner,
  Button,
  ConfirmDialog,
  ErrorState,
  InlineMessage,
  ListRow,
  LoadingState,
  PlayerRow,
  RowGroup,
  Screen,
  SectionHeader,
  SpotsLeft,
  SportPhoto,
  SportTag,
  StatusBadge,
  TextField,
  color,
  fill,
  motion,
  radius,
  space,
  useReducedMotion,
  useToast,
} from "../theme";

type Busy = "join" | "waitlist" | "leave" | "cancel" | "offer" | "result" | `invite:${string}` | `checkIn:${string}` | null;

/** One match: when, where, who; join (with a small confirmation), waitlist, leave, cancel, share, invite, check-in, result. */
export function MatchDetailScreen({ matchId, now: fixedNow }: { matchId: string; now?: Date }) {
  const { locale, activities, me, back, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.matchUi;
  const toast = useToast();
  const backAction = useBack();
  const reduced = useReducedMotion();
  const [match, setMatch] = useState<Match | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<MatchParticipant[]>([]);
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Busy>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The join was refused because the sport is not on my profile: the banner then offers "Add this sport".
  const [needsSport, setNeedsSport] = useState(false);
  const [confirm, setConfirm] = useState<"leave" | "cancel" | null>(null);
  const [result, setResult] = useState("");
  const [resultError, setResultError] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const morph = useRef(new Animated.Value(1)).current;

  const handle = useCallback(
    (reason: unknown, fallback: string): string | null => {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
        return null;
      }
      return describeError(reason, copy, fallback).message;
    },
    [copy, onSessionExpired],
  );

  const load = useCallback(async () => {
    try {
      const loaded = await getMatch(matchId);
      setMatch(loaded);
      setLoadError(null);
      const [people, myFriends] = await Promise.allSettled([
        listMatchParticipants(matchId),
        isJoined(loaded) ? listFriends() : Promise.resolve([] as SocialUser[]),
      ]);
      if (people.status === "fulfilled") setParticipants(people.value);
      if (myFriends.status === "fulfilled") setFriends(myFriends.value);
    } catch (reason) {
      const message = handle(reason, t.loadDetailError);
      if (message) setLoadError(message);
    }
  }, [handle, matchId, t.loadDetailError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(kind: Exclude<Busy, null>, action: () => Promise<void>) {
    setBusy(kind);
    setActionError(null);
    setNeedsSport(false);
    try {
      await action();
    } catch (reason) {
      const message = handle(reason, t.actionFailed);
      if (message) {
        setActionError(message);
        setNeedsSport(reason instanceof ApiError && reason.code === "ACTIVITY_NOT_ON_PROFILE");
      }
    } finally {
      setBusy(null);
    }
  }

  function playMorph() {
    if (reduced) return;
    morph.setValue(0);
    Animated.timing(morph, {
      toValue: 1,
      duration: motion.duration.joinMorph,
      easing: motion.easing.standard,
      useNativeDriver: true,
    }).start();
  }

  if (!match) {
    return (
      <Screen header={{ title: copy.nav.matchDetail, back: backAction }} bottom="safeArea" testID="match-detail">
        {loadError ? <ErrorState locale={locale} message={loadError} onRetry={() => void load()} /> : <LoadingState locale={locale} rows={3} />}
      </Screen>
    );
  }

  const now = fixedNow ?? new Date();
  const state = matchState(match, now);
  const started = Date.parse(match.startAt) <= now.getTime();
  const place = matchPlace(locale, match);
  const sport = { slug: match.activitySlug, name: activityName(activities, match.activitySlug) };
  const day = dayLabel(locale, match.startAt, now);
  const time = formatTime(locale, match.startAt);
  const owner = match.viewerStatus === "OWNER";
  const joined = isJoined(match);
  // The roster comes from the server; if it is slow or failed, still show my own row once I am in the match.
  const roster: MatchParticipant[] =
    joined && me && !participants.some((person) => person.userId === me.id)
      ? [...participants, { userId: me.id, username: me.username, displayName: me.displayName, joinedAt: match.createdAt, checkedInAt: null }]
      : participants;

  const join = () =>
    act("join", async () => {
      const updated = await joinMatch(match.id);
      setMatch(updated);
      playMorph();
      toast.show(place ? fill(t.joinedToast, { day, time, place }) : fill(t.joinedToastNoPlace, { day, time }));
      void load();
    });

  const waitlist = () =>
    act("waitlist", async () => {
      setMatch(await waitlistForMatch(match.id));
      toast.show(t.waitlistToast);
    });

  const leave = () =>
    act("leave", async () => {
      setMatch(await leaveMatch(match.id));
      setConfirm(null);
      toast.show(t.left);
      void load();
    });

  const cancel = () =>
    act("cancel", async () => {
      await cancelMatch(match.id);
      setConfirm(null);
      toast.show(t.cancelled);
      back();
    });

  const primaryAction = (() => {
    if (match.status === "CANCELLED" || started) return null;
    switch (match.viewerStatus) {
      case "NONE":
        return match.availableSpots > 0 ? (
          <Button label={t.join} onPress={join} loading={busy === "join"} loadingLabel={t.joining} testID="match-join" />
        ) : (
          <Button label={t.waitlist} onPress={waitlist} loading={busy === "waitlist"} loadingLabel={t.waitlisting} testID="match-waitlist" />
        );
      case "OFFERED":
        return (
          <View style={styles.stack}>
            <Banner
              tone="info"
              locale={locale}
              message={fill(t.offer, { time: match.offerExpiresAt ? formatTime(locale, match.offerExpiresAt) : time })}
            />
            <Button
              label={t.acceptOffer}
              onPress={() =>
                act("offer", async () => {
                  setMatch(await acceptWaitlistOffer(match.id));
                  playMorph();
                  toast.show(place ? fill(t.joinedToast, { day, time, place }) : fill(t.joinedToastNoPlace, { day, time }));
                })
              }
              loading={busy === "offer"}
              loadingLabel={t.joining}
            />
            <Button
              variant="tertiary"
              label={t.declineOffer}
              onPress={() =>
                act("offer", async () => {
                  setMatch(await declineWaitlistOffer(match.id));
                  toast.show(t.offerDeclined);
                })
              }
            />
          </View>
        );
      case "WAITLISTED":
        return (
          <View style={styles.stack}>
            <InlineMessage tone="info" message={t.youAreWaitlisted} />
            <Button
              variant="secondary"
              label={t.leaveWaitlist}
              onPress={() =>
                act("leave", async () => {
                  setMatch(await leaveMatch(match.id));
                  toast.show(t.left);
                })
              }
              loading={busy === "leave"}
              loadingLabel={t.leaving}
            />
          </View>
        );
      default:
        return null;
    }
  })();

  return (
    <Screen
      header={{
        title: copy.nav.matchDetail,
        back: backAction,
        rightAction: { kind: "icon", icon: "share", accessibilityLabel: t.share, onPress: () => void shareMatch(locale, activities, match) },
      }}
      bottom="safeArea"
      refreshControl={
        <RefreshControl
          tintColor={color.text}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      testID="match-detail"
    >
      <View style={styles.sections}>
        <View style={[styles.stack, styles.hero]}>
          <SportPhoto slug={match.activitySlug} testID="match-detail-photo" />
          <View style={styles.titleRow}>
            <SportTag sport={sport} />
            {match.format ? (
              <AppText variant="caption" color="textSecondary">
                {match.format}
              </AppText>
            ) : null}
            {state === "live" ? <StatusBadge status="live" locale={locale} /> : null}
            {state === "cancelled" ? <StatusBadge status="cancelled" locale={locale} /> : null}
          </View>
          <AppText variant="headline" accessibilityRole="header">
            {match.title}
          </AppText>
          <AppText variant="time">{`${day} ${time}`}</AppText>
          <AppText color="textSecondary">
            {`${formatLongDate(locale, match.startAt)} · ${time}–${formatTime(locale, match.endAt)}`}
          </AppText>
          {place ? <AppText>{place}</AppText> : null}
          <AppText variant="caption" color="textSecondary">
            {fill(t.organiser, { name: match.ownerDisplayName })}
          </AppText>
          {match.resultText ? <AppText variant="bodyStrong">{fill(t.resultShown, { result: match.resultText })}</AppText> : null}
        </View>

        <View style={styles.spotsRow}>
          <SpotsLeft taken={match.participantCount} capacity={match.maxPlayers} locale={locale} align="left" />
          {joined ? (
            <Animated.View style={{ opacity: morph, transform: [{ scale: morph.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }}>
              <StatusBadge status="confirmed" locale={locale} testID="match-joined-badge" />
            </Animated.View>
          ) : null}
        </View>

        {actionError ? (
          <Banner
            tone="error"
            locale={locale}
            message={actionError}
            action={needsSport ? { label: t.addSportAction, onPress: () => push({ name: "profileSports" }) } : undefined}
            onDismiss={() => {
              setActionError(null);
              setNeedsSport(false);
            }}
            testID="match-action-error"
          />
        ) : null}

        {primaryAction}
        {owner && !started ? <InlineMessage tone="info" message={t.youOwn} /> : null}

        {joined && match.status !== "CANCELLED" ? (
          <View style={styles.actions}>
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              label={copy.profileUi.chat.matchChat}
              onPress={() =>
                void openConversation({ kind: "MATCH", matchId: match.id })
                  .then((conversation) => push({ name: "conversation", conversationId: conversation.id, title: conversation.title }))
                  .catch(() => undefined)
              }
              testID="match-chat"
            />
          </View>
        ) : null}

        {/* Share lives in the header; directions is the one inline secondary action. */}
        {place ? (
          <View style={styles.actions}>
            <Button variant="secondary" size="sm" fullWidth={false} icon="place" label={t.directions} onPress={() => void openDirections(locale, match)} />
          </View>
        ) : null}

        {match.description ? (
          <View style={styles.stack}>
            <SectionHeader title={t.about} />
            <AppText>{match.description}</AppText>
          </View>
        ) : null}

        <View style={styles.stack}>
          <SectionHeader title={fill(t.playersCount, { taken: match.participantCount, capacity: match.maxPlayers })} />
          {roster.length === 0 ? (
            <AppText color="textSecondary">{t.noPlayers}</AppText>
          ) : (
            <RowGroup>
              {roster.map((person) => (
                <PlayerRow
                  key={person.userId}
                  locale={locale}
                  displayName={person.displayName}
                  username={person.username}
                  detail={person.checkedInAt ? t.checkedIn : undefined}
                  trailing={
                    owner && started && !person.checkedInAt ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth={false}
                        label={t.checkIn}
                        loading={busy === `checkIn:${person.userId}`}
                        onPress={() =>
                          act(`checkIn:${person.userId}`, async () => {
                            await checkInMatchParticipant(match.id, person.userId);
                            toast.show(t.checkInDone);
                            void load();
                          })
                        }
                      />
                    ) : undefined
                  }
                />
              ))}
            </RowGroup>
          )}
        </View>

        {joined && !started && match.status !== "CANCELLED" ? (
          <View style={styles.stack}>
            <SectionHeader title={t.inviteFriends} />
            {friends.length === 0 ? (
              <AppText color="textSecondary">{t.noFriendsToInvite}</AppText>
            ) : (
              <RowGroup>
                {friends
                  .filter((friend) => !participants.some((person) => person.userId === friend.id))
                  .map((friend) => (
                    <ListRow
                      key={friend.id}
                      title={friend.displayName}
                      subtitle={`@${friend.username}`}
                      trailing={
                        invited.has(friend.id) ? (
                          <StatusBadge status="pending" locale={locale} label={t.invitedBadge} />
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            fullWidth={false}
                            label={t.invite}
                            loading={busy === `invite:${friend.id}`}
                            onPress={() =>
                              act(`invite:${friend.id}`, async () => {
                                await inviteToMatch(match.id, friend.id);
                                setInvited((current) => new Set(current).add(friend.id));
                                toast.show(t.invited);
                              })
                            }
                          />
                        )
                      }
                    />
                  ))}
              </RowGroup>
            )}
          </View>
        ) : null}

        {owner && started && match.status !== "CANCELLED" ? (
          <View style={styles.stack}>
            <SectionHeader title={t.result} />
            <TextField
              label={t.resultLabel}
              locale={locale}
              value={result}
              onChangeText={setResult}
              placeholder={t.resultPlaceholder}
              helper={t.resultHelper}
              maxLength={120}
              error={resultError}
              testID="match-result"
            />
            <Button
              variant="secondary"
              label={t.submitResult}
              loading={busy === "result"}
              onPress={() => {
                if (!result.trim()) {
                  setResultError(t.resultRequired);
                  return;
                }
                setResultError(undefined);
                void act("result", async () => {
                  await submitCasualMatchResult(match.id, result.trim());
                  toast.show(t.resultSaved);
                  void load();
                });
              }}
            />
          </View>
        ) : null}

        {!started && match.status !== "CANCELLED" && (match.viewerStatus === "PARTICIPANT" || owner) ? (
          <Button
            variant="destructiveSecondary"
            label={owner ? t.cancel : t.leave}
            onPress={() => setConfirm(owner ? "cancel" : "leave")}
            testID={owner ? "match-cancel" : "match-leave"}
          />
        ) : null}

        {!owner && me ? <ReportButton locale={locale} targetType="MATCH" targetId={match.id} onSessionExpired={onSessionExpired} /> : null}
      </View>

      <ConfirmDialog
        visible={confirm !== null}
        title={fill(confirm === "cancel" ? t.cancelTitle : t.leaveTitle, { day: day === copy.ui.today || day === copy.ui.tomorrow ? day.toLocaleLowerCase(localeTag(locale)) : day, time })}
        body={confirm === "cancel" ? t.cancelBody : t.leaveBody}
        confirmLabel={confirm === "cancel" ? t.cancel : t.leaveConfirm}
        cancelLabel={t.keep}
        destructive
        loading={busy === "leave" || busy === "cancel"}
        loadingLabel={confirm === "cancel" ? t.cancelling : t.leaving}
        onConfirm={confirm === "cancel" ? cancel : leave}
        onCancel={() => setConfirm(null)}
        testID="match-confirm"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[2] },
  hero: { overflow: "hidden", borderRadius: radius.md, padding: space[3] },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
  spotsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[3] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
