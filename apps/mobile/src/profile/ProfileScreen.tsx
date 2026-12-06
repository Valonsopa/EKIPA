import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import { activityName, useApp, type Route } from "../app/AppContext";
import { displayCity } from "../lib/cities";
import { flagEmoji } from "./LocationFields";
import { PortraitMenu, usePortrait } from "./portrait";
import {
  AppText,
  Avatar,
  Banner,
  Button,
  ConfirmDialog,
  ListRow,
  RowGroup,
  LoadingState,
  Screen,
  SectionHeader,
  SportTag,
  StatusBadge,
  space,
} from "../theme";

/** Profile tab: who I am, my sports, and rows to everything I manage. Sign-out asks first. */
export function ProfileScreen() {
  const { locale, me, activities, push, signOut, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi;
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const portrait = usePortrait(me?.id);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  async function doSignOut() {
    setSigningOut(true);
    setError(null);
    try {
      await signOut();
    } catch {
      setError(t.signOutFailed);
      setSigningOut(false);
      setConfirmSignOut(false);
    }
  }

  if (!me) {
    return (
      <Screen header={{ title: copy.ui.tabProfile }} bottom="tabBar" testID="profile-screen">
        <LoadingState locale={locale} rows={4} />
      </Screen>
    );
  }

  const sportNames = me.activitySlugs.map((slug) => activityName(activities, slug));
  const rows: { route: Route; title: string; subtitle: string; testID: string }[] = [
    { route: { name: "profileSports" }, title: copy.nav.profileSports, subtitle: sportNames.length > 0 ? sportNames.join(", ") : t.sportsNone, testID: "profile-row-sports" },
    { route: { name: "lookingToPlay" }, title: copy.nav.lookingToPlay, subtitle: t.lookingSubtitle, testID: "profile-row-looking" },
    { route: { name: "friends" }, title: copy.nav.friends, subtitle: t.friendsSubtitle, testID: "profile-row-friends" },
    { route: { name: "esports" }, title: copy.nav.esports, subtitle: t.esportsSubtitle, testID: "profile-row-esports" },
  ];
  const accountRows: { route: Route; title: string; subtitle: string; testID: string }[] = [
    { route: { name: "settings" }, title: copy.nav.settings, subtitle: t.settingsSubtitle, testID: "profile-row-settings" },
    { route: { name: "safety" }, title: copy.nav.safety, subtitle: t.safetySubtitle, testID: "profile-row-safety" },
  ];

  return (
    <Screen
      header={{ title: copy.ui.tabProfile, rightAction: { kind: "text", label: copy.nav.profileEdit, onPress: () => push({ name: "profileEdit" }) } }}
      bottom="tabBar"
      testID="profile-screen"
    >
      <View style={styles.sections}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}

        <View style={styles.identity}>
          <Pressable
            onPress={() => setPhotoMenu(true)}
            disabled={photoBusy}
            accessibilityRole="button"
            accessibilityLabel={t.photo.menuTitle}
            accessibilityState={{ busy: photoBusy }}
            testID="profile-avatar"
            style={photoBusy ? styles.avatarBusy : undefined}
          >
            <Avatar name={me.displayName} imageUri={portrait ?? undefined} size={space[16]} />
          </Pressable>
          <View style={styles.identityText}>
            <AppText variant="headline">{me.displayName}</AppText>
            <AppText color="textSecondary" testID="profile-place">
              {[`@${me.username}`, [me.showFlag ? flagEmoji(me.countryCode) : "", me.city ? displayCity(locale, me.city) : ""].filter(Boolean).join(" ")]
                .filter(Boolean)
                .join(" · ")}
            </AppText>
            <View style={styles.badges}>
              {me.emailVerified ? (
                <StatusBadge status="verified" locale={locale} label={copy.emailVerified} />
              ) : (
                <StatusBadge status="pending" locale={locale} label={t.notVerified} />
              )}
            </View>
          </View>
        </View>

        {photoBusy ? <AppText variant="caption" color="textSecondary">{t.photo.saving}</AppText> : null}
        <PortraitMenu
          locale={locale}
          userId={me.id}
          open={photoMenu}
          onClose={() => setPhotoMenu(false)}
          onSessionExpired={onSessionExpired}
          onBusyChange={setPhotoBusy}
        />

        {me.activitySlugs.length > 0 ? (
          <View style={styles.tags}>
            {me.activitySlugs.map((slug) => {
              const rank = me.activityRanks.find((item) => item.activitySlug === slug)?.rankCode;
              return (
                <View key={slug} style={styles.tag}>
                  <SportTag sport={{ slug, name: activityName(activities, slug) }} />
                  <AppText variant="caption" color="textSecondary">
                    {rank ? t.rank.replace("{rank}", rankLabel(rank)) : copy.unranked}
                  </AppText>
                </View>
              );
            })}
          </View>
        ) : null}

        <RowGroup>
          <ListRow
            title={copy.nav.profileCompletion}
            subtitle={copy.profileUi.completion.body}
            onPress={() => push({ name: "profileCompletion" })}
            testID="profile-row-completion"
          />
          <ListRow
            title={copy.nav.notifications}
            subtitle={copy.profileUi.notify.title}
            onPress={() => push({ name: "notifications" })}
            testID="profile-row-notifications"
          />
          <ListRow
            title={copy.nav.messages}
            subtitle={copy.profileUi.chat.inboxTitle}
            onPress={() => push({ name: "inbox" })}
            testID="profile-row-messages"
          />
          <ListRow
            title={copy.nav.leaderboard}
            subtitle={copy.profileUi.xp.title}
            onPress={() => push({ name: "leaderboard" })}
            testID="profile-row-leaderboard"
          />
          <ListRow
            title={copy.nav.profileDetails}
            subtitle={copy.profileUi.completion.items.schedule}
            onPress={() => push({ name: "profileDetails" })}
            testID="profile-row-details"
          />
        </RowGroup>

        <View>
          <SectionHeader title={t.sectionPlay} />
          <RowGroup>
            {rows.map((row) => (
              <ListRow key={row.testID} title={row.title} subtitle={row.subtitle} onPress={() => push(row.route)} testID={row.testID} />
            ))}
          </RowGroup>
        </View>

        <View>
          <SectionHeader title={t.sectionAccount} />
          <RowGroup>
            {accountRows.map((row) => (
              <ListRow key={row.testID} title={row.title} subtitle={row.subtitle} onPress={() => push(row.route)} testID={row.testID} />
            ))}
          </RowGroup>
        </View>

        <Button label={copy.logout} variant="destructiveSecondary" onPress={() => setConfirmSignOut(true)} testID="profile-sign-out" />
      </View>

      <ConfirmDialog
        visible={confirmSignOut}
        title={t.signOutTitle}
        body={t.signOutBody}
        confirmLabel={copy.logout}
        cancelLabel={t.keep}
        destructive
        loading={signingOut}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => void doSignOut()}
        testID="sign-out-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  identity: { flexDirection: "row", alignItems: "center", gap: space[4] },
  avatarBusy: { opacity: 0.5 },
  identityText: { flex: 1, gap: space[1] },
  badges: { flexDirection: "row" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  tag: { gap: space[1] },
});

/** A rank code as words, never the raw enum: "GOLD_I" → "Gold I", "SILVER_III" → "Silver III". */
export function rankLabel(code: string): string {
  return code
    .split("_")
    .filter(Boolean)
    .map((part) => (/^[IVX]+$/.test(part) ? part : part.charAt(0) + part.slice(1).toLowerCase()))
    .join(" ");
}
