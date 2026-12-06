import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  SessionExpiredError,
  listConversations,
  listMessages,
  markConversationRead,
  muteConversation,
  openMessageSocket,
  sendChatMessage,
  type ChatMessage,
  type Conversation,
  type MessageSocket,
} from "../api";
import { useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { formatTime } from "../lib/time";
import { ReportButton } from "../moderation/ReportButton";
import { AppText, Banner, Button, ChipRow, EmptyState, ListRow, RowGroup, Screen, TextField } from "../theme/ui";
import { color, radius, space } from "../theme/tokens";

const KINDS = ["all", "DIRECT", "MATCH", "TEAM"] as const;

/** Conversations with unread counts, filtered All / Friends / Matches / Teams. */
export function InboxScreen() {
  const { locale, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.chat;
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listConversations(kind === "all" ? undefined : kind)
      .then((value) => live && setItems(value))
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof SessionExpiredError) onSessionExpired();
        else setError(t.loadFailed);
      });
    return () => {
      live = false;
    };
  }, [kind, onSessionExpired, t.loadFailed]);

  return (
    <Screen header={{ title: copy.nav.messages, back: useBack() }} bottom="safeArea" testID="inbox">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <ChipRow
          options={KINDS.map((v) => ({ value: v, label: t.filters[v] }))}
          selected={kind}
          onToggle={setKind}
          accessibilityLabel={t.inboxTitle}
          locale={locale}
          testID="inbox-filter"
        />
        {items && items.length === 0 ? (
          <EmptyState title={t.empty} testID="inbox-empty" />
        ) : items ? (
          <RowGroup>
            {items.map((c) => (
              <ListRow
                key={c.id}
                title={c.title}
                subtitle={c.last ? `${c.last.senderName}: ${c.last.body}` : t.empty2}
                meta={[c.muted ? t.muted : null, c.unread > 0 ? t.unread.replace("{n}", String(c.unread)) : null].filter(Boolean).join(" · ") || undefined}
                onPress={() => push({ name: "conversation", conversationId: c.id, title: c.title })}
                testID={`inbox-row-${c.id}`}
              />
            ))}
          </RowGroup>
        ) : null}
      </View>
    </Screen>
  );
}

type Row = ChatMessage & { pending?: boolean; failed?: boolean };

let counter = 0;
function newClientId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

/** One conversation: history over REST, live frames over the socket, optimistic sends that can be retried safely. */
export function ConversationScreen({ conversationId, title }: { conversationId: string; title?: string }) {
  const { locale, me, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.chat;
  const [rows, setRows] = useState<Row[]>([]); // oldest first
  const [text, setText] = useState("");
  const [online, setOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const socket = useRef<MessageSocket | null>(null);

  const merge = useCallback((incoming: ChatMessage[]) => {
    setRows((current) => {
      const byClient = new Map(current.map((r) => [`${r.senderId}:${r.clientId}`, r]));
      for (const m of incoming) byClient.set(`${m.senderId}:${m.clientId}`, m);
      return [...byClient.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const page = await listMessages(conversationId);
      merge(page);
      await markConversationRead(conversationId).catch(() => undefined);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(t.noAccess);
    }
  }, [conversationId, merge, onSessionExpired, t.noAccess]);

  useEffect(() => {
    void load();
    const live = openMessageSocket({
      onMessage: (m) => {
        if (m.conversationId !== conversationId) return;
        merge([m]);
        void markConversationRead(conversationId).catch(() => undefined);
      },
      onState: (isOnline) => {
        setOnline(isOnline);
        if (isOnline) void load(); // repair anything missed while offline
      },
    });
    live.subscribe(conversationId);
    socket.current = live;
    return () => live.close();
  }, [conversationId, load, merge]);

  const deliver = useCallback(
    async (row: Row) => {
      setRows((current) => current.map((r) => (r.clientId === row.clientId && r.senderId === row.senderId ? { ...r, pending: true, failed: false } : r)));
      try {
        const stored = await sendChatMessage(conversationId, row.body, row.clientId);
        merge([stored]);
      } catch (reason) {
        if (reason instanceof SessionExpiredError) onSessionExpired();
        setRows((current) => current.map((r) => (r.clientId === row.clientId && r.senderId === row.senderId ? { ...r, pending: false, failed: true } : r)));
      }
    },
    [conversationId, merge, onSessionExpired],
  );

  function send() {
    const body = text.trim();
    if (!body || !me) return;
    const row: Row = {
      id: newClientId(), conversationId, senderId: me.id, senderName: me.displayName, body, clientId: newClientId(),
      createdAt: new Date().toISOString(), pending: true,
    };
    setText("");
    setRows((current) => [...current, row]);
    void deliver(row);
  }

  return (
    <Screen
      header={{ title: title ?? copy.nav.messages, back: useBack() }}
      bottom="safeArea"
      keyboardAvoiding
      footer={
        <View style={styles.composer}>
          <View style={styles.input}>
            <TextField label={t.placeholder} locale={locale} value={text} onChangeText={setText} maxLength={2000} testID="chat-input" />
          </View>
          <Button label={t.send} onPress={send} disabled={!text.trim()} fullWidth={false} testID="chat-send" />
        </View>
      }
      testID="conversation"
    >
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        {!online ? <Banner tone="warning" locale={locale} message={t.offline} /> : null}
        <View style={styles.row}>
          <Button
            variant="secondary"
            size="sm"
            fullWidth={false}
            label={muted ? t.unmute : t.mute}
            onPress={() => {
              const next = !muted;
              setMuted(next);
              void muteConversation(conversationId, next).catch(() => setMuted(!next));
            }}
            testID="chat-mute"
          />
        </View>
        {rows.length === 0 ? <AppText color="textSecondary">{t.empty2}</AppText> : null}
        {rows.map((m) => {
          const mine = m.senderId === me?.id;
          return (
            <Pressable
              key={`${m.senderId}:${m.clientId}`}
              disabled={!m.failed}
              onPress={() => void deliver(m)}
              onLongPress={mine || m.pending || m.failed ? undefined : () => setReportTarget(m.id)}
              accessibilityRole={m.failed ? "button" : "text"}
              accessibilityActions={mine ? undefined : [{ name: "longpress", label: copy.report }]}
              onAccessibilityAction={mine ? undefined : () => setReportTarget(m.id)}
              accessibilityLabel={`${m.senderName}, ${m.body}`}
              style={[styles.bubble, mine ? styles.mine : styles.theirs]}
              testID={`chat-message-${m.clientId}`}
            >
              {!mine ? <AppText variant="caption" color="textSecondary">{m.senderName}</AppText> : null}
              <AppText>{m.body}</AppText>
              <AppText variant="caption" color="textSecondary">
                {m.failed ? t.retry : m.pending ? t.sending : formatTime(locale, m.createdAt)}
              </AppText>
            </Pressable>
          );
        })}
        {reportTarget ? (
          <ReportButton locale={locale} targetType="MESSAGE" targetId={reportTarget} onSessionExpired={onSessionExpired} open onOpenChange={(open) => !open && setReportTarget(null)} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[2] },
  row: { flexDirection: "row" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: space[2] },
  input: { flex: 1 },
  bubble: { maxWidth: "85%", padding: space[3], borderRadius: radius.md, gap: 2 },
  mine: { alignSelf: "flex-end", backgroundColor: color.sunken },
  theirs: { alignSelf: "flex-start", backgroundColor: color.surface },
});
