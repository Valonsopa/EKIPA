import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { createReport, SessionExpiredError, type ReportReason, type ReportTargetType } from "../api";
import { errorMessage } from "../i18n/errorMessages";

const REASONS: ReportReason[] = ["SPAM", "HARASSMENT", "HATE", "CHEATING", "INAPPROPRIATE", "IMPERSONATION", "OTHER"];

type Props = {
  locale: Locale;
  targetType: ReportTargetType;
  targetId: string;
  onSessionExpired?: () => void;
};

/**
 * "Report" on a profile, post, match or team (AC-19). The report goes to the moderators' queue; it never restricts
 * anyone by itself.
 */
export function ReportButton({ locale, targetType, targetId, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const [open, setOpen] = useState(false);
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

  if (!open) {
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setOpen(true);
            setNotice("");
          }}
          style={styles.trigger}
        >
          <Text style={styles.triggerText}>{copy.report}</Text>
        </Pressable>
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.sheet}>
      <Text style={styles.title}>{copy.reportTitle}</Text>
      <Text style={styles.label}>{copy.reportReasonLabel}</Text>
      <View style={styles.reasons}>
        {REASONS.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === option }}
            onPress={() => setReason(option)}
            style={[styles.reason, reason === option && styles.reasonSelected]}
          >
            <Text style={[styles.reasonText, reason === option && styles.reasonTextSelected]}>
              {copy.reportReasons[option]}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        accessibilityLabel={copy.reportDetails}
        placeholder={copy.reportDetails}
        placeholderTextColor="#72796b"
        value={details}
        onChangeText={setDetails}
        maxLength={1000}
        multiline
        style={styles.input}
      />
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy || !reason }}
          disabled={busy || !reason}
          onPress={() => void send()}
          style={[styles.send, (busy || !reason) && styles.disabled]}
        >
          <Text style={styles.sendText}>{copy.reportSend}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.trigger}>
          <Text style={styles.triggerText}>{copy.reportCancel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { alignSelf: "flex-start", paddingVertical: 6 },
  triggerText: { color: "#fb7185", fontSize: 13, fontWeight: "700" },
  notice: { color: "#4ade80", fontSize: 13, marginTop: 4 },
  sheet: { gap: 8, marginTop: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#3f2a33" },
  title: { fontSize: 15, fontWeight: "700", color: "#f4f6fb" },
  label: { fontSize: 13, color: "#9aa8bb" },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  reason: { borderWidth: 1, borderColor: "#304157", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  reasonSelected: { backgroundColor: "#fb7185", borderColor: "#fb7185" },
  reasonText: { color: "#c3cedc", fontSize: 12 },
  reasonTextSelected: { color: "#140a0d", fontWeight: "700" },
  input: {
    minHeight: 60,
    borderWidth: 1,
    borderColor: "#304157",
    borderRadius: 10,
    padding: 10,
    color: "#f4f6fb",
    textAlignVertical: "top",
  },
  error: { color: "#fda4af", fontSize: 13 },
  actions: { flexDirection: "row", alignItems: "center", gap: 14 },
  send: { backgroundColor: "#fb7185", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9 },
  sendText: { color: "#140a0d", fontWeight: "700" },
  disabled: { opacity: 0.5 },
});
