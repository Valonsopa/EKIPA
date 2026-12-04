import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { formatFullDateTime } from "../lib/time";
import { AppText, Banner, Button, ConfirmDialog, InlineMessage, LoadingState, SectionHeader, TextField, color, fill, space } from "../theme";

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
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);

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
    return formatFullDateTime(locale, value);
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

  function askDeletion() {
    if (password.length === 0) {
      setPasswordError(copy.moderationUi.passwordRequired);
      return;
    }
    setPasswordError(undefined);
    setConfirmDelete(true);
  }

  function requestDeletion() {
    void run(async () => {
      try {
        setDeletion(await requestAccountDeletion(password));
        setPassword("");
      } finally {
        setConfirmDelete(false);
      }
    }, copy.deleteAccountError);
  }

  function cancelDeletion() {
    void run(async () => {
      setDeletion(await cancelAccountDeletion());
      setNotice(copy.deleteAccountCancelled);
    }, copy.deleteAccountError);
  }

  return (
    <View style={styles.card}>
      {notice ? <InlineMessage tone="success" message={notice} /> : null}
      {error ? <InlineMessage tone="error" message={error} /> : null}
      {moderation === null || deletion === null ? (
        <LoadingState locale={locale} rows={2} />
      ) : (
        <>
          {moderation.suspendedUntil ? (
            <Banner tone="warning" locale={locale} message={fill(copy.suspendedBanner, { time: time(moderation.suspendedUntil) })} />
          ) : moderation.mutedUntil ? (
            <Banner tone="warning" locale={locale} message={fill(copy.mutedBanner, { time: time(moderation.mutedUntil) })} />
          ) : null}

          <SectionHeader title={copy.moderationDecisionsTitle} />
          {moderation.decisions.length === 0 ? <AppText color="textSecondary">{copy.moderationNoDecisions}</AppText> : null}
          {moderation.decisions.map((decision) => (
            <View key={decision.actionId} style={styles.decision}>
              <AppText variant="bodyStrong">
                {`${copy.moderationActions[decision.action]} · ${time(decision.occurredAt)}`}
              </AppText>
              <AppText>{fill(copy.moderationReason, { reason: decision.reason })}</AppText>
              {decision.sanctionEndsAt && decision.active ? (
                <AppText color="textSecondary">{fill(copy.moderationUntil, { time: time(decision.sanctionEndsAt) })}</AppText>
              ) : null}
              {decision.liftedAt ? <AppText color="textSecondary">{copy.moderationLifted}</AppText> : null}
              {decision.appeal ? (
                <AppText>{fill(copy.appealStatuses[decision.appeal.status], { reason: decision.appeal.decisionReason ?? "" })}</AppText>
              ) : appealing === decision.actionId ? (
                <View style={styles.form}>
                  <TextField
                    label={copy.appealPlaceholder}
                    locale={locale}
                    value={appealText}
                    onChangeText={setAppealText}
                    helper={copy.moderationUi.appealHelper}
                    maxLength={1000}
                    multiline
                  />
                  <Button label={copy.appealSend} onPress={() => sendAppeal(decision)} loading={busy} loadingLabel={copy.moderationUi.sending} />
                </View>
              ) : (
                <Button
                  variant="secondary"
                  fullWidth={false}
                  label={copy.appeal}
                  onPress={() => {
                    setAppealing(decision.actionId);
                    setAppealText("");
                  }}
                />
              )}
            </View>
          ))}

          {moderation.reports.length > 0 ? (
            <>
              <SectionHeader title={copy.myReportsTitle} />
              {moderation.reports.map((report) => (
                <AppText key={report.id}>
                  {`${copy.reportReasons[report.reasonCode]} · ${time(report.createdAt)} · ${copy.myReportStatuses[report.status]}`}
                </AppText>
              ))}
            </>
          ) : null}

          <SectionHeader title={copy.deleteAccountTitle} />
          {deletion.status === "PENDING" && deletion.scheduledFor ? (
            <>
              <Banner tone="warning" locale={locale} message={fill(copy.deleteAccountScheduled, { time: time(deletion.scheduledFor) })} />
              <Button variant="secondary" label={copy.deleteAccountCancel} onPress={cancelDeletion} loading={busy} />
            </>
          ) : (
            <>
              <AppText>{copy.deleteAccountBody}</AppText>
              <TextField
                label={copy.deleteAccountPassword}
                locale={locale}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                error={passwordError}
              />
              <Button variant="destructive" label={copy.deleteAccountButton} onPress={askDeletion} />
            </>
          )}
        </>
      )}
      <ConfirmDialog
        visible={confirmDelete}
        title={copy.moderationUi.deleteConfirmTitle}
        body={copy.moderationUi.deleteConfirmBody}
        confirmLabel={copy.moderationUi.deleteConfirm}
        cancelLabel={copy.moderationUi.keep}
        destructive
        loading={busy}
        loadingLabel={copy.moderationUi.deleting}
        onConfirm={requestDeletion}
        onCancel={() => setConfirmDelete(false)}
        testID="delete-account-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3] },
  decision: { gap: space[1], paddingVertical: space[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  form: { gap: space[2] },
});
