import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  SessionExpiredError,
  acceptFriendRequest,
  blockUser,
  fetchPlayerProfile,
  inviteToMatch,
  listMatches,
  openConversation,
  removeFriend,
  sendFriendRequest,
  type Match,
  type PublicProfile,
} from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { displayCity } from "../lib/cities";
import { ReportButton } from "../moderation/ReportButton";
import { flagEmoji } from "./LocationFields";
import { usePortrait } from "./portrait";
import { Avatar, AppText, Banner, Button, EmptyState, ListRow, RowGroup, Screen, SportTag, fill, useToast } from "../theme";
import { space } from "../theme/tokens";

/** Matches the viewer organises that have not started: the only ones the server lets them invite to. */
export function invitableMatches(matches: Match[], now: number = Date.now()): Match[] {
  return matches.filter((m) => m.viewerStatus === "OWNER" && m.status !== "CANCELLED" && new Date(m.startAt).getTime() > now);
}

/**
 * Another player's profile (T14). Everything shown comes from the server already filtered for this viewer; the
 * actions follow the friendship state. Friends can be messaged and invited to a match the viewer organises.
 */
export function PlayerProfileScreen({ playerId }: { playerId: string }) {
  const { locale, activities, onSessionExpired, back, push } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.player;
  const c = copy.profileUi.completion;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ownMatches, setOwnMatches] = useState<Match[] | null>(null);
  const toast = useToast();
  const portrait = usePortrait(playerId);

  const load = useCallback(async () => {
    try {
      setProfile(await fetchPlayerProfile(playerId));
      setMissing(false);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setMissing(true);
    }
  }, [playerId, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(run: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await run();
      if (after) after();
      else await load();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const header = { title: copy.nav.playerProfile, back: useBack() };
  if (missing || !profile) {
    return (
      <Screen header={header} bottom="safeArea" testID="player-profile">
        {missing ? <EmptyState title={t.notFound} testID="player-profile-missing" /> : null}
      </Screen>
    );
  }

  const d = profile.details;
  const flag = flagEmoji(profile.countryCode);
  const place = [flag, profile.city ? displayCity(locale, profile.city) : null].filter(Boolean).join(" ");
  const action =
    profile.relationship === "NONE" ? (
      <Button label={t.addFriend} loading={busy} onPress={() => void act(() => sendFriendRequest(profile.id))} testID="player-add-friend" />
    ) : profile.relationship === "REQUEST_SENT" ? (
      <Button variant="secondary" label={t.pending} disabled onPress={() => undefined} testID="player-pending" />
    ) : profile.relationship === "REQUEST_RECEIVED" ? (
      <Button label={t.accept} loading={busy} onPress={() => void act(() => acceptFriendRequest(profile.id))} testID="player-accept" />
    ) : profile.relationship === "FRIENDS" ? (
      <Button variant="secondary" label={t.unfriend} loading={busy} onPress={() => void act(() => removeFriend(profile.id))} testID="player-unfriend" />
    ) : null;

  return (
    <Screen header={header} bottom="safeArea" testID="player-profile">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <View style={styles.identity}>
          <Avatar name={profile.displayName} imageUri={portrait ?? undefined} size={space[16]} />
          <View style={styles.identityText}>
            <AppText variant="headline">{profile.displayName}</AppText>
            <AppText color="textSecondary">{[`@${profile.username}`, place].filter(Boolean).join(" · ")}</AppText>
          </View>
        </View>
        {profile.bio ? <AppText>{profile.bio}</AppText> : null}
        {profile.activitySlugs.length > 0 ? (
          <View style={styles.tags}>
            {profile.activitySlugs.map((slug) => (
              <SportTag key={slug} sport={{ slug, name: activityName(activities, slug) }} />
            ))}
          </View>
        ) : null}
        {d.languages.length > 0 ? (
          <AppText color="textSecondary">
            {t.languages}: {d.languages.map((l) => c.languageNames[l as keyof typeof c.languageNames] ?? l).join(", ")}
          </AppText>
        ) : null}
        {d.playStyle ? (
          <AppText color="textSecondary">
            {t.style}: {c.styles[d.playStyle as keyof typeof c.styles] ?? d.playStyle}
          </AppText>
        ) : null}
        {d.interests.length > 0 ? (
          <AppText color="textSecondary" testID="player-interests">
            {c.interestsLabel}: {d.interests.join(", ")}
          </AppText>
        ) : null}
        {d.activityPreferences.map((p) => {
          const parts = [
            p.skillLevel ? c.skills[p.skillLevel as keyof typeof c.skills] ?? p.skillLevel : null,
            p.experienceYears !== null && p.experienceYears !== undefined ? `${c.yearsLabel}: ${p.experienceYears}` : null,
            p.positions && p.positions.length > 0 ? p.positions.join(", ") : null,
          ].filter(Boolean);
          return parts.length > 0 ? (
            <AppText key={p.activitySlug} color="textSecondary" testID={`player-pref-${p.activitySlug}`}>
              {activityName(activities, p.activitySlug)}: {parts.join(" · ")}
            </AppText>
          ) : null;
        })}
        {d.preferredDays.length > 0 ? (
          <AppText color="textSecondary">
            {t.schedule}: {d.preferredDays.map((day) => c.days[day as keyof typeof c.days] ?? day).join(", ")}
            {d.preferredTimes.length > 0 ? ` · ${d.preferredTimes.map((x) => c.times[x as keyof typeof c.times] ?? x).join(", ")}` : ""}
          </AppText>
        ) : null}
        {action}
        {profile.relationship === "FRIENDS" ? (
          <Button
            variant="secondary"
            label={copy.profileUi.chat.message}
            loading={busy}
            onPress={() =>
              void act(
                async () => {
                  const conversation = await openConversation({ kind: "DIRECT", userId: profile.id });
                  push({ name: "conversation", conversationId: conversation.id, title: conversation.title });
                },
                () => undefined,
              )
            }
            testID="player-message"
          />
        ) : null}
        {profile.relationship === "FRIENDS" ? (
          <Button
            variant="secondary"
            label={t.inviteToMatch}
            loading={busy && ownMatches === null}
            onPress={() => void act(async () => setOwnMatches(invitableMatches(await listMatches())), () => undefined)}
            testID="player-invite-match"
          />
        ) : null}
        {profile.relationship === "FRIENDS" && ownMatches !== null ? (
          ownMatches.length === 0 ? (
            <AppText color="textSecondary" testID="player-invite-none">{t.inviteNone}</AppText>
          ) : (
            <View style={styles.more}>
              <AppText variant="caption" color="textSecondary">{t.inviteChoose}</AppText>
              <RowGroup>
                {ownMatches.map((match) => (
                  <ListRow
                    key={match.id}
                    title={match.title}
                    subtitle={new Date(match.startAt).toLocaleString(locale)}
                    onPress={() =>
                      void act(
                        () => inviteToMatch(match.id, profile.id),
                        () => {
                          setOwnMatches(null);
                          toast.show(fill(t.invited, { match: match.title }));
                        },
                      )
                    }
                    testID={`player-invite-${match.id}`}
                  />
                ))}
              </RowGroup>
            </View>
          )
        ) : null}
        {profile.relationship !== "SELF" ? (
          <View style={styles.more}>
            <ReportButton locale={locale} targetType="USER" targetId={profile.id} onSessionExpired={onSessionExpired} />
            <Button
              variant="destructiveSecondary"
              icon="block"
              label={copy.blockUser}
              loading={busy}
              onPress={() => void act(() => blockUser(profile.id), back)}
              testID="player-block"
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
  identity: { flexDirection: "row", alignItems: "center", gap: space[3] },
  identityText: { flex: 1, gap: 2 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  more: { gap: space[2] },
});
