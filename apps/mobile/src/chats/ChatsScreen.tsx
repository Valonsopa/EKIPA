import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getCopy } from "@ekipa/i18n";
import {
  SessionExpiredError,
  listConversations,
  listFriends,
  listStories,
  openConversation,
  type Conversation,
  type SocialUser,
  type StoryGroup,
} from "../api";
import { useApp } from "../app/AppContext";
import { dayLabel, formatTime, isToday } from "../lib/time";
import { usePortrait } from "../profile/portrait";
import { AppText, Avatar, Banner, EmptyState, Icon, LoadingState, Screen, fill, useFontsReady } from "../theme";
import { color, control, gradient, iconSize, radius, space, textColor, textStyle } from "../theme/tokens";

const RING = 68;
const RING_WIDTH = 3;

/**
 * The Chats tab: friends' photo posts on top (circles like stories; a coloured ring means something new), a
 * search for friends to start a chat, then every conversation newest first with unread ones in bold with a dot.
 */
export function ChatsScreen() {
  const { locale, me, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.chats;
  const chat = copy.profileUi.chat;
  const fontsReady = useFontsReady();
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [conversations, groups, friendList] = await Promise.allSettled([listConversations(), listStories(), listFriends()]);
    const expired = [conversations, groups, friendList].some((r) => r.status === "rejected" && r.reason instanceof SessionExpiredError);
    if (expired) {
      onSessionExpired();
      return;
    }
    if (conversations.status === "fulfilled") setItems(conversations.value);
    else {
      setItems((current) => current ?? []);
      setError(chat.loadFailed);
    }
    if (groups.status === "fulfilled") setStories(groups.value);
    if (friendList.status === "fulfilled") setFriends(friendList.value);
  }, [chat.loadFailed, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      needle
        ? friends.filter((f) => f.displayName.toLowerCase().includes(needle) || f.username.toLowerCase().includes(needle)).slice(0, 8)
        : [],
    [friends, needle],
  );

  async function chatWith(friend: SocialUser) {
    try {
      const conversation = await openConversation({ kind: "DIRECT", userId: friend.id });
      setQuery("");
      push({ name: "conversation", conversationId: conversation.id, title: conversation.title || friend.displayName });
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(t.openFailed);
    }
  }

  const mine = stories.find((g) => g.you);
  const others = stories.filter((g) => !g.you);

  return (
    <Screen
      header={{ title: copy.ui.tabChats }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text} />}
      testID="chats-screen"
    >
      <View style={styles.sections}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRow} testID="chats-stories">
          {me ? (
            <View style={styles.storyItem}>
              <StoryCircle
                userId={me.id}
                name={me.displayName}
                fresh={false}
                hasStories={Boolean(mine)}
                label={mine ? fill(copy.stories.openUser, { name: copy.stories.yours }) : copy.stories.add}
                onPress={() => push(mine ? { name: "storyViewer", userId: me.id } : { name: "storyCreate" })}
                testID="story-me"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.stories.add}
                onPress={() => push({ name: "storyCreate" })}
                hitSlop={6}
                style={styles.addBadge}
                testID="story-add"
              >
                <Icon name="create" size={iconSize.inline} color={color.onBrand} />
              </Pressable>
              <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.storyName}>
                {copy.stories.yours}
              </AppText>
            </View>
          ) : null}
          {others.map((g) => (
            <View key={g.userId} style={styles.storyItem}>
              <StoryCircle
                userId={g.userId}
                name={g.displayName}
                fresh={!g.allSeen}
                hasStories
                label={fill(copy.stories.openUser, { name: g.displayName }) + (g.allSeen ? "" : `, ${copy.stories.unseen}`)}
                onPress={() => push({ name: "storyViewer", userId: g.userId })}
                testID={`story-${g.userId}`}
              />
              <AppText variant="caption" color={g.allSeen ? "textSecondary" : "text"} numberOfLines={1} style={styles.storyName}>
                {g.displayName}
              </AppText>
            </View>
          ))}
        </ScrollView>

        <View>
          <View style={styles.search}>
            <Icon name="search" size={iconSize.button} color={textColor.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.searchPlaceholder}
              placeholderTextColor={color.textTertiary}
              selectionColor={color.focus}
              accessibilityLabel={t.searchLabel}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              maxLength={50}
              style={[textStyle("bodyLarge", fontsReady), styles.searchInput, { color: color.text }]}
              testID="chats-search"
            />
            {query.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={copy.search.queryClear} onPress={() => setQuery("")} hitSlop={8} testID="chats-search-clear">
                <Icon name="close" size={iconSize.inline} color={textColor.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          {needle ? (
            <View style={styles.results} testID="chats-friend-results">
              {matches.length === 0 ? (
                <AppText variant="body" color="textSecondary" style={styles.noResult}>
                  {t.noFriends}
                </AppText>
              ) : (
                matches.map((f) => (
                  <PersonRow
                    key={f.id}
                    userId={f.id}
                    title={f.displayName}
                    subtitle={`@${f.username}`}
                    accessibilityLabel={fill(t.openChat, { name: f.displayName })}
                    onPress={() => void chatWith(f)}
                    testID={`chats-friend-${f.id}`}
                  />
                ))
              )}
            </View>
          ) : null}
        </View>

        {items === null ? (
          <LoadingState locale={locale} rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title={t.empty} testID="chats-empty" />
        ) : (
          <View testID="chats-list">
            {items.map((c) => {
              const unread = c.unread > 0;
              const when = c.last ? (isToday(c.last.createdAt) ? formatTime(locale, c.last.createdAt) : dayLabel(locale, c.last.createdAt)) : "";
              const preview = c.last ? (c.kind === "DIRECT" ? c.last.body : `${c.last.senderName}: ${c.last.body}`) : chat.empty2;
              return (
                <PersonRow
                  key={c.id}
                  userId={c.otherUserId}
                  title={c.title}
                  subtitle={preview}
                  meta={when}
                  unread={unread}
                  muted={c.muted}
                  accessibilityLabel={[c.title, preview, when, unread ? chat.unread.replace("{n}", String(c.unread)) : null, c.muted ? chat.muted : null]
                    .filter(Boolean)
                    .join(", ")}
                  onPress={() => push({ name: "conversation", conversationId: c.id, title: c.title })}
                  testID={`chats-row-${c.id}`}
                />
              );
            })}
          </View>
        )}
      </View>
    </Screen>
  );
}

function StoryCircle({
  userId,
  name,
  fresh,
  hasStories,
  label,
  onPress,
  testID,
}: {
  userId: string;
  name: string;
  fresh: boolean;
  hasStories: boolean;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const portrait = usePortrait(userId);
  const inner = <Avatar name={name} imageUri={portrait ?? undefined} size={RING - RING_WIDTH * 2 - 4} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID}>
      {fresh ? (
        <LinearGradient colors={[...gradient.brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ring} testID={`${testID}-fresh`}>
          <View style={styles.ringGap}>{inner}</View>
        </LinearGradient>
      ) : (
        <View style={[styles.ring, hasStories ? styles.ringSeen : styles.ringNone]}>
          <View style={styles.ringGap}>{inner}</View>
        </View>
      )}
    </Pressable>
  );
}

function PersonRow({
  userId,
  title,
  subtitle,
  meta,
  unread = false,
  muted = false,
  accessibilityLabel,
  onPress,
  testID,
}: {
  userId: string | null;
  title: string;
  subtitle: string;
  meta?: string;
  unread?: boolean;
  muted?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  testID: string;
}) {
  const portrait = usePortrait(userId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
      testID={testID}
    >
      <Avatar name={title} imageUri={portrait ?? undefined} size={space[12]} />
      <View style={styles.rowText}>
        <AppText variant={unread ? "rowTitle" : "bodyLarge"} numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant={unread ? "bodyStrong" : "body"} color={unread ? "text" : "textSecondary"} numberOfLines={1} testID={`${testID}-preview`}>
          {subtitle}
        </AppText>
      </View>
      <View style={styles.rowEnd}>
        {meta ? (
          <AppText variant="caption" color={unread ? "text" : "textTertiary"}>
            {meta}
          </AppText>
        ) : null}
        {unread ? <View style={[styles.dot, muted ? styles.dotMuted : null]} testID={`${testID}-unread`} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[5] },
  storyRow: { gap: space[4], paddingVertical: space[1], paddingRight: space[4] },
  storyItem: { width: RING + 4, alignItems: "center", gap: space[1] },
  storyName: { maxWidth: RING + 4, textAlign: "center" },
  ring: { width: RING, height: RING, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  ringSeen: { borderWidth: 2, borderColor: color.borderStrong },
  ringNone: { borderWidth: 0 },
  ringGap: { padding: 2, borderRadius: radius.full, backgroundColor: color.bg },
  addBadge: {
    position: "absolute",
    top: RING - 22,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.brand[500],
    borderWidth: 2,
    borderColor: color.bg,
  },
  search: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.full,
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
    backgroundColor: color.surface,
  },
  searchInput: { flex: 1, paddingVertical: space[2] },
  results: { marginTop: space[2], borderRadius: radius.md, backgroundColor: color.surface, overflow: "hidden" },
  noResult: { padding: space[4] },
  row: { flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[2], minHeight: 64 },
  rowPressed: { opacity: 0.7 },
  rowText: { flex: 1, gap: 2 },
  rowEnd: { alignItems: "flex-end", gap: space[1], minWidth: 44 },
  dot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: color.brand[500] },
  dotMuted: { backgroundColor: color.textTertiary },
});
