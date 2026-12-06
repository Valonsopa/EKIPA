import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { getCopy } from "@ekipa/i18n";
import {
  ApiError,
  SessionExpiredError,
  deleteStory,
  fetchStoryImageDataUri,
  listMatches,
  listStories,
  markStorySeen,
  postStory,
  type Match,
  type StoryGroup,
} from "../api";
import { useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { dayLabel, formatTime } from "../lib/time";
import { isJoined } from "../matches/matchFormat";
import { ReportButton } from "../moderation/ReportButton";
import { usePortrait } from "../profile/portrait";
import { AppText, Avatar, Banner, Button, ChipRow, EmptyState, Icon, LoadingState, Screen, TextField, useToast } from "../theme";
import { color, iconSize, radius, space, textColor } from "../theme/tokens";

/** How long one picture stays before the viewer moves on by itself. */
export const STORY_SHOW_MS = 6000;
const RECENT_MATCH_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

type Picked = { uri: string; mimeType: "image/png" | "image/jpeg" };

/** Opens the photo library (no forced crop: match photos are often wide). Null when the person cancels. */
export async function pickStoryPhoto(): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.85,
    // iOS: hand over JPEG instead of HEIC, which the server does not accept.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, mimeType: asset.mimeType === "image/png" ? "image/png" : "image/jpeg" };
}

/**
 * One person's posts, like a story: bars on top show how many there are, tap the right side for the next one and
 * the left side for the previous one; each moves on by itself after a few seconds. Opening a post marks it seen.
 * Your own posts can be deleted; someone else's can be reported.
 */
export function StoryViewerScreen({ userId, showMs = STORY_SHOW_MS }: { userId: string; showMs?: number }) {
  const { locale, back, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.stories;
  const toast = useToast();
  const headerBack = useBack();
  const [group, setGroup] = useState<StoryGroup | null | undefined>(undefined);
  const [index, setIndex] = useState(0);
  const [image, setImage] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const portrait = usePortrait(userId);
  const seen = useRef(new Set<string>());

  const fail = useCallback(
    (reason: unknown) => {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(t.loadFailed);
    },
    [onSessionExpired, t.loadFailed],
  );

  useEffect(() => {
    let live = true;
    listStories()
      .then((groups) => {
        if (!live) return;
        const found = groups.find((g) => g.userId === userId) ?? null;
        setGroup(found);
        // Start at the first post not seen yet, like the story row promises.
        const firstNew = found ? found.stories.findIndex((s) => !s.seen) : -1;
        setIndex(firstNew > 0 ? firstNew : 0);
      })
      .catch((reason) => live && (fail(reason), setGroup(null)));
    return () => {
      live = false;
    };
  }, [fail, userId]);

  const story = group?.stories[index];

  useEffect(() => {
    if (!story) return;
    let live = true;
    setImage(undefined);
    fetchStoryImageDataUri(story.id)
      .then((uri) => live && setImage(uri))
      .catch((reason) => live && (fail(reason), setImage(null)));
    if (!group?.you && !seen.current.has(story.id)) {
      seen.current.add(story.id);
      markStorySeen(story.id).catch(() => undefined); // a missed "seen" only keeps the ring coloured
    }
    return () => {
      live = false;
    };
  }, [fail, group?.you, story]);

  const count = group?.stories.length ?? 0;
  const next = useCallback(() => {
    if (index + 1 < count) setIndex(index + 1);
    else back();
  }, [back, count, index]);
  const previous = () => setIndex((i) => Math.max(0, i - 1));

  // Moves on by itself once the picture is on screen (not while the report dialog is open).
  useEffect(() => {
    if (!image || reporting || showMs <= 0) return undefined;
    const timer = setTimeout(next, showMs);
    return () => clearTimeout(timer);
  }, [image, next, reporting, showMs]);

  async function remove() {
    if (!story || !group) return;
    try {
      await deleteStory(story.id);
      toast.show(t.deleted);
      const rest = group.stories.filter((s) => s.id !== story.id);
      if (rest.length === 0) {
        back();
        return;
      }
      setGroup({ ...group, stories: rest });
      setIndex((i) => Math.min(i, rest.length - 1));
    } catch (reason) {
      fail(reason);
    }
  }

  return (
    <Screen header={{ title: group?.displayName ?? t.title, back: headerBack }} bottom="safeArea" testID="story-viewer">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        {group === undefined ? (
          <LoadingState locale={locale} rows={1} />
        ) : !group || !story ? (
          <EmptyState title={t.empty} body={t.hint} testID="story-empty" />
        ) : (
          <>
            <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {group.stories.map((s, i) => (
                <View key={s.id} style={[styles.bar, i <= index ? styles.barOn : null]} />
              ))}
            </View>
            <View style={styles.who}>
              <Avatar name={group.displayName} imageUri={portrait ?? undefined} size={space[10]} />
              <View style={styles.whoText}>
                <AppText variant="label">{group.you ? t.yours : group.displayName}</AppText>
                <AppText variant="caption" color="textSecondary">
                  {[`${dayLabel(locale, story.createdAt)} ${formatTime(locale, story.createdAt)}`, story.matchTitle].filter(Boolean).join(" · ")}
                </AppText>
              </View>
            </View>
            <View style={[styles.frame, { aspectRatio: story.width / story.height }]} testID="story-frame">
              {image ? (
                <Image source={{ uri: image }} resizeMode="cover" style={styles.image} accessibilityLabel={story.caption ?? t.title} accessibilityIgnoresInvertColors />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.previous}
                onPress={previous}
                disabled={index === 0}
                style={styles.zoneLeft}
                testID="story-previous"
              />
              <Pressable accessibilityRole="button" accessibilityLabel={t.next} onPress={next} style={styles.zoneRight} testID="story-next" />
            </View>
            {story.caption ? (
              <AppText variant="bodyLarge" testID="story-caption">
                {story.caption}
              </AppText>
            ) : null}
            {group.you ? (
              <Button label={t.delete} variant="destructiveSecondary" onPress={() => void remove()} testID="story-delete" />
            ) : (
              <ReportButton
                locale={locale}
                targetType="STORY"
                targetId={story.id}
                onSessionExpired={onSessionExpired}
                open={reporting}
                onOpenChange={setReporting}
              />
            )}
            {!group.you && !reporting ? (
              <Button label={t.report} variant="tertiary" icon="report" onPress={() => setReporting(true)} testID="story-report" />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

/** Post a photo after a match: pick it, add a caption and (optionally) the match, then post for friends. */
export function StoryCreateScreen({ pick = pickStoryPhoto, now: fixedNow }: { pick?: () => Promise<Picked | null>; now?: Date }) {
  const { locale, back, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.stories;
  const toast = useToast();
  const headerBack = useBack();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [caption, setCaption] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const now = fixedNow ?? new Date();
    // Matches I played in the last few days (already started), newest first.
    listMatches({ from: new Date(now.getTime() - RECENT_MATCH_DAYS * DAY_MS).toISOString(), to: now.toISOString() })
      .then((items) => {
        if (!live) return;
        const mine = items
          .filter((m) => isJoined(m) && m.status !== "CANCELLED" && Date.parse(m.startAt) <= now.getTime())
          .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
        setMatches(mine);
        if (mine.length > 0) setMatchId(mine[0].id);
      })
      .catch(() => live && setMatches([])); // the match is optional: posting still works
    return () => {
      live = false;
    };
  }, [fixedNow]);

  async function choose() {
    setError(null);
    const picked = await pick();
    if (picked) setPhoto(picked);
  }

  async function submit() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      await postStory(photo.uri, photo.mimeType, { caption, matchId: matchId ?? undefined });
      toast.show(t.posted);
      back();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else if (reason instanceof ApiError && reason.code === "SERVICE_UNAVAILABLE") setError(t.unavailable);
      else setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const NONE = "none";
  return (
    <Screen header={{ title: t.add, back: headerBack }} bottom="safeArea" keyboardAvoiding testID="story-create">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.pick}
          onPress={() => void choose()}
          style={[styles.picker, photo ? null : styles.pickerEmpty]}
          testID="story-pick"
        >
          {photo ? (
            <Image source={{ uri: photo.uri }} resizeMode="cover" style={styles.image} accessible={false} accessibilityIgnoresInvertColors />
          ) : (
            <>
              <Icon name="create" size={iconSize.header} color={textColor.textSecondary} />
              <AppText variant="label" color="textSecondary">
                {t.pick}
              </AppText>
            </>
          )}
        </Pressable>
        <TextField
          label={t.captionLabel}
          locale={locale}
          value={caption}
          onChangeText={setCaption}
          placeholder={t.captionPlaceholder}
          maxLength={200}
          optional
          testID="story-caption-input"
        />
        {matches.length > 0 ? (
          <View style={styles.matchPick}>
            <AppText variant="label">{t.matchLabel}</AppText>
            <ChipRow
              options={[...matches.map((m) => ({ value: m.id, label: m.title })), { value: NONE, label: t.noMatch }]}
              selected={matchId ?? NONE}
              onToggle={(value) => setMatchId(value === NONE ? null : value)}
              accessibilityLabel={t.matchLabel}
              locale={locale}
              testID="story-match"
            />
          </View>
        ) : null}
        <AppText variant="caption" color="textSecondary">
          {t.hint}
        </AppText>
        <Button
          label={t.post}
          onPress={() => void submit()}
          disabled={!photo}
          disabledReason={t.pick}
          loading={busy}
          loadingLabel={t.posting}
          fullWidth
          testID="story-post"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  bars: { flexDirection: "row", gap: space[1] },
  bar: { flex: 1, height: 3, borderRadius: radius.full, backgroundColor: color.borderStrong },
  barOn: { backgroundColor: color.text },
  who: { flexDirection: "row", alignItems: "center", gap: space[3] },
  whoText: { flex: 1 },
  frame: { width: "100%", maxHeight: 560, borderRadius: radius.md, overflow: "hidden", backgroundColor: color.sunken },
  image: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  zoneLeft: { position: "absolute", left: 0, top: 0, bottom: 0, width: "35%" },
  zoneRight: { position: "absolute", right: 0, top: 0, bottom: 0, width: "65%" },
  picker: { width: "100%", aspectRatio: 4 / 5, borderRadius: radius.md, overflow: "hidden", backgroundColor: color.sunken },
  pickerEmpty: { alignItems: "center", justifyContent: "center", gap: space[2], borderWidth: 1, borderStyle: "dashed", borderColor: color.borderStrong },
  matchPick: { gap: space[2] },
});
