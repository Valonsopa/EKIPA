import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { createReport, SessionExpiredError, type ReportReason, type ReportTargetType } from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { AppText, Button, ChipRow, InlineMessage, TextField, color, control, radius, space } from "../theme";

const REASONS: ReportReason[] = ["SPAM", "HARASSMENT", "HATE", "CHEATING", "INAPPROPRIATE", "IMPERSONATION", "OTHER"];

type Props = {
  locale: Locale;
  targetType: ReportTargetType;
  targetId: string;
  onSessionExpired?: () => void;
  /**
   * Controlled mode for list rows: the trigger is the row's overflow button (spec 6.6: report and block never
   * show as a link on every row), so this component only renders the report form while `open` and the
   * confirmation after sending.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/**
 * "Report" on a profile, post, match or team (AC-19). The report goes to the moderators' queue; it never restricts
 * anyone by itself.
 */
export function ReportButton({ locale, targetType, targetId, onSessionExpired, open: controlledOpen, onOpenChange }: Props) {
  const copy = getCopy(locale);
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : ownOpen;
  const setOpen = (next: boolean) => {
    if (controlled) onOpenChange?.(next);
    else setOwnOpen(next);
    if (next) setNotice("");
  };
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function send() {
    if (!reason) return;
    setBusy(true);
    setError("");
    try {
      await createReport({ targetType, targetId, reasonCode: reason, details: details.trim() || null });
      setOpen(false);
      setReason(null);
      setDetails("");
      setNotice(copy.reportSent);
    } catch (caught) {
      if (caught instanceof SessionExpiredError && onSessionExpired) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.reportError));
    } finally {
      setBusy(false);
    }
  }

  if (!open && controlled) {
    return notice ? (
      <View style={styles.inList}>
        <InlineMessage tone="success" message={notice} />
      </View>
    ) : null;
  }

  if (!open) {
    return (
      <View style={styles.wrap}>
        <Button
          variant="tertiary"
          size="sm"
          fullWidth={false}
          icon="report"
          label={copy.report}
          onPress={() => setOpen(true)}
        />
        {notice ? <InlineMessage tone="success" message={notice} /> : null}
      </View>
    );
  }

  return (
    <View style={[styles.sheet, controlled ? styles.inList : null]}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        {copy.reportTitle}
      </AppText>
      <AppText variant="label">{copy.reportReasonLabel}</AppText>
      <ChipRow
        options={REASONS.map((option) => ({ value: option, label: copy.reportReasons[option] }))}
        selected={reason}
        onToggle={(option) => {
          setReason(option);
          setError("");
        }}
        accessibilityLabel={copy.reportReasonLabel}
        locale={locale}
        mode="wrap"
      />
      <TextField
        label={copy.reportDetails}
        locale={locale}
        value={details}
        onChangeText={setDetails}
        maxLength={1000}
        multiline
      />
      {error ? <InlineMessage tone="error" message={error} /> : null}
      <View style={styles.actions}>
        <Button
          variant="destructive"
          label={copy.reportSend}
          onPress={() => {
            if (!reason) {
              setError(copy.moderationUi.reasonRequired);
              return;
            }
            void send();
          }}
          loading={busy}
          loadingLabel={copy.moderationUi.sending}
        />
        <Button variant="tertiary" label={copy.reportCancel} onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "flex-start", gap: space[1] },
  sheet: {
    gap: space[3],
    marginTop: space[2],
    padding: space[4],
    borderRadius: radius.md,
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
    backgroundColor: color.surface,
  },
  /** Inside a full-width row group: keep the form off the screen edges. */
  inList: { marginHorizontal: space[4], marginBottom: space[3] },
  actions: { gap: space[2] },
});
