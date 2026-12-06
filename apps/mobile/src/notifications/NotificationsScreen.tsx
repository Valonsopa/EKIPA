import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  SessionExpiredError,
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  saveNotificationPreferences,
  type AppNotification,
  type NotificationPreferences,
} from "../api";
import { useApp, type Route } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { AppText, Banner, Button, ChipRow, EmptyState, FilterChip, ListRow, RowGroup, Screen } from "../theme/ui";
import { space } from "../theme/tokens";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Turns a server deep link into a route. Anything that is not exactly a known type with a UUID is ignored. */
export function routeForDeepLink(link: string): Route | null {
  const [type, id] = link.split(":");
  if (!id || !UUID.test(id)) return null;
  if (type === "conversation") return { name: "conversation", conversationId: id };
  if (type === "player") return { name: "playerProfile", playerId: id };
  return null;
}

type Quiet = "off" | "night";
const NIGHT = { start: 22, end: 7 };

export function NotificationsScreen() {
  const { locale, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.notify;
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([fetchNotifications(), fetchNotificationPreferences()])
      .then(([n, p]) => {
        if (!live) return;
        setItems(n.items);
        setPrefs(p);
      })
      .catch((reason) => {
        if (reason instanceof SessionExpiredError) onSessionExpired();
        else if (live) setError(t.saveFailed);
      });
    return () => {
      live = false;
    };
  }, [onSessionExpired, t.saveFailed]);

  async function savePrefs(next: NotificationPreferences) {
    const before = prefs;
    setPrefs(next); // optimistic, rolled back below if the server refuses
    try {
      setPrefs(await saveNotificationPreferences(next));
    } catch {
      setPrefs(before);
      setError(t.saveFailed);
    }
  }

  function open(item: AppNotification) {
    setItems((current) => current?.map((i) => (i.id === item.id ? { ...i, read: true } : i)) ?? null);
    void markNotificationRead(item.id).catch(() => undefined);
    const route = routeForDeepLink(item.deepLink);
    if (route) push(route);
  }

  const quiet: Quiet = prefs?.quietStartHour === NIGHT.start && prefs?.quietEndHour === NIGHT.end ? "night" : "off";
  return (
    <Screen header={{ title: copy.nav.notifications, back: useBack() }} bottom="safeArea" testID="notifications">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        {items && items.length === 0 ? (
          <EmptyState title={t.empty} testID="notifications-empty" />
        ) : items ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              label={t.markAll}
              onPress={() => {
                setItems(items.map((i) => ({ ...i, read: true })));
                void markAllNotificationsRead().catch(() => undefined);
              }}
              testID="notifications-read-all"
            />
            <RowGroup>
              {items.map((item) => (
                <ListRow
                  key={item.id}
                  title={t.kinds[item.kind].replace("{name}", item.actorName ?? "")}
                  subtitle={item.read ? undefined : "•"}
                  onPress={() => open(item)}
                  testID={`notification-${item.id}`}
                />
              ))}
            </RowGroup>
          </>
        ) : null}

        {prefs ? (
          <View style={styles.stack}>
            <AppText variant="label">{t.prefsTitle}</AppText>
            <View style={styles.chips}>
              {(["messages", "social", "matches"] as const).map((key) => (
                <FilterChip
                  key={key}
                  role="checkbox"
                  label={t.categories[key]}
                  selected={prefs[key]}
                  onPress={() => void savePrefs({ ...prefs, [key]: !prefs[key] })}
                  testID={`pref-${key}`}
                />
              ))}
            </View>
            <AppText variant="label">{t.quietLabel}</AppText>
            <ChipRow
              options={[
                { value: "off", label: t.quietOff },
                { value: "night", label: t.quietNight },
              ]}
              selected={quiet}
              onToggle={(v) =>
                void savePrefs({ ...prefs, quietStartHour: v === "night" ? NIGHT.start : null, quietEndHour: v === "night" ? NIGHT.end : null })
              }
              accessibilityLabel={t.quietLabel}
              locale={locale}
              testID="pref-quiet"
            />
            <AppText variant="caption" color="textSecondary">
              {t.pushNote}
            </AppText>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: space[3] }, chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] } });
