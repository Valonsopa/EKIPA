import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  appealModerationDecision,
  cancelAccountDeletion,
  getAccountDeletion,
  getMyModeration,
  requestAccountDeletion,
  SessionExpiredError,
  type AccountDeletion,
  type MyModeration,
  type MyModerationDecision,
} from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { AppCard } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  onSessionExpired: () => void;
};

const APPEAL_MIN = 10;

/**
 * The profile's safety and privacy section: current restrictions, moderation decisions with appeals (AC-19), the
 * person's own reports, and "Delete my account" with its grace period and cancellation (AC-25).
 */
export function AccountSafetyPanel({ locale, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const [moderation, setModeration] = useState<MyModeration | null>(null);
  const [deletion, setDeletion] = useState<AccountDeletion | null>(null);
  const [appealing, setAppealing] = useState<string | null>(null);
  const [appealText, setAppealText] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const fail = useCallback((caught: unknown, fallback: string) => {
    if (caught instanceof SessionExpiredError) onSessionExpired();
    else setError(errorMessage(caught, copy, fallback));
  }, [copy, onSessionExpired]);

  const load = useCallback(async () => {
    try {
      const [mine, deletionState] = await Promise.all([getMyModeration(), getAccountDeletion()]);
      setModeration(mine);
      setDeletion(deletionState);
    } catch (caught) {
      fail(caught, copy.moderationLoadError);
    }
  }, [copy.moderationLoadError, fail]);

  useEffect(() => {
    void load();
  }, [load]);

  function time(value: string) {
    return new Date(value).toLocaleString(locale, {
      timeZone: "Europe/Skopje",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await action();
    } catch (caught) {
      fail(caught, fallback);
    } finally {
      setBusy(false);
    }
  }

  function sendAppeal(decision: MyModerationDecision) {
    const message = appealText.trim();
    if (message.length < APPEAL_MIN) {
      setError(copy.appealTooShort);
      return;
    }
    void run(async () => {
      await appealModerationDecision(decision.actionId, message);
      setAppealing(null);
      setAppealText("");
      setNotice(copy.appealSent);
      await load();
    }, copy.moderationLoadError);
  }

  function requestDeletion() {
    void run(async () => {
      setDeletion(await requestAccountDeletion(password));
      setPassword("");
    }, copy.deleteAccountError);
  }

  function cancelDeletion() {
    void run(async () => {
      setDeletion(await cancelAccountDeletion());
      setNotice(copy.deleteAccountCancelled);
    }, copy.deleteAccountError);
  }

  return (
    <AppCard style={styles.card}>
      <Text style={styles.heading}>{copy.safetyTitle}</Text>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {moderation === null || deletion === null ? <ActivityIndicator /> : (
        <>
          {moderation.suspendedUntil ? (
            <Text style={styles.warning}>{copy.suspendedBanner.replace("{time}", time(moderation.suspendedUntil))}</Text>
          ) : moderation.mutedUntil ? (
            <Text style={styles.warning}>{copy.mutedBanner.replace("{time}", time(moderation.mutedUntil))}</Text>
          ) : null}

          <Text style={styles.subheading}>{copy.moderationDecisionsTitle}</Text>
          {moderation.decisions.length === 0 ? <Text style={styles.body}>{copy.moderationNoDecisions}</Text> : null}
          {moderation.decisions.map((decision) => (
            <View key={decision.actionId} style={styles.decision}>
              <Text style={styles.decisionTitle}>
                {copy.moderationActions[decision.action]} · {time(decision.occurredAt)}
              </Text>
              <Text style={styles.body}>{copy.moderationReason.replace("{reason}", decision.reason)}</Text>
              {decision.sanctionEndsAt && decision.active ? (
                <Text style={styles.body}>{copy.moderationUntil.replace("{time}", time(decision.sanctionEndsAt))}</Text>
              ) : null}
              {decision.liftedAt ? <Text style={styles.body}>{copy.moderationLifted}</Text> : null}
              {decision.appeal ? (
                <Text style={styles.body}>
                  {copy.appealStatuses[decision.appeal.status].replace("{reason}", decision.appeal.decisionReason ?? "")}
                </Text>
              ) : appealing === decision.actionId ? (
                <View style={styles.form}>
                  <TextInput
                    accessibilityLabel={copy.appealPlaceholder}
                    placeholder={copy.appealPlaceholder}
                    placeholderTextColor="#72796b"
                    value={appealText}
                    onChangeText={setAppealText}
                    maxLength={1000}
                    multiline
                    style={styles.input}
                  />
                  <PanelButton label={copy.appealSend} onPress={() => sendAppeal(decision)} disabled={busy} />
                </View>
              ) : (
                <PanelButton
                  label={copy.appeal}
                  onPress={() => {
                    setAppealing(decision.actionId);
                    setAppealText("");
                  }}
                  disabled={busy}
                />
              )}
            </View>
          ))}

          {moderation.reports.length > 0 ? (
            <>
              <Text style={styles.subheading}>{copy.myReportsTitle}</Text>
              {moderation.reports.map((report) => (
                <Text key={report.id} style={styles.body}>
                  {copy.reportReasons[report.reasonCode]} · {time(report.createdAt)} · {copy.myReportStatuses[report.status]}
                </Text>
              ))}
            </>
          ) : null}

          <Text style={styles.subheading}>{copy.deleteAccountTitle}</Text>
          {deletion.status === "PENDING" && deletion.scheduledFor ? (
            <>
              <Text style={styles.warning}>
                {copy.deleteAccountScheduled.replace("{time}", time(deletion.scheduledFor))}
              </Text>
              <PanelButton label={copy.deleteAccountCancel} onPress={cancelDeletion} disabled={busy} />
            </>
          ) : (
            <>
              <Text style={styles.body}>{copy.deleteAccountBody}</Text>
              <TextInput
                accessibilityLabel={copy.deleteAccountPassword}
                placeholder={copy.deleteAccountPassword}
                placeholderTextColor="#72796b"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                style={styles.input}
              />
              <PanelButton
                label={copy.deleteAccountButton}
                onPress={requestDeletion}
                disabled={busy || password.length === 0}
                destructive
              />
            </>
          )}
        </>
      )}
    </AppCard>
  );
}

function PanelButton({ label, onPress, disabled, destructive = false }: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, destructive && styles.destructive, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, marginTop: 16 },
  heading: { fontSize: 18, fontWeight: "700" },
  subheading: { fontSize: 15, fontWeight: "700", marginTop: 8 },
  body: { fontSize: 14, lineHeight: 20 },
  warning: { color: "#92400e", fontSize: 14, lineHeight: 20 },
  notice: { color: "#166534", fontSize: 14 },
  error: { color: "#b91c1c", fontSize: 14 },
  decision: { gap: 4, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#9aa8bb" },
  decisionTitle: { fontSize: 14, fontWeight: "700" },
  form: { gap: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: "#9aa8bb", borderRadius: 8, padding: 10 },
  button: {
    alignSelf: "flex-start",
    backgroundColor: "#171a21",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  destructive: { backgroundColor: "#b91c1c" },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#ffffff", fontWeight: "700" },
});
