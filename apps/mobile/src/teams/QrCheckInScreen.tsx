import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  checkInWithQr,
  issueCheckInToken,
  SessionExpiredError,
  type CheckInToken,
  type TeamMatch,
  type TeamMatchRosterEntry,
} from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, useSportTheme } from "../theme/sportTheme";
import { QrCode } from "./QrCode";

type Props = {
  locale: Locale;
  match: TeamMatch;
  /** "show": the player's own code. "scan": the referee or a captain scans players' codes. */
  mode: "show" | "scan";
  onClose: () => void;
  onSessionExpired: () => void;
  /** Called after each successful scan, so the match screen can refresh its roster. */
  onCheckedIn?: (entry: TeamMatchRosterEntry) => void;
};

export function QrCheckInScreen({ locale, match, mode, onClose, onSessionExpired, onCheckedIn }: Props) {
  const copy = getCopy(locale);
  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.title}>{copy.qrCheckInTitle}</Text>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.close}>{copy.close}</Text>
        </Pressable>
      </View>
      <Text style={styles.subtitle}>
        {copy.teamMatchVersus.replace("{home}", match.homeTeamName).replace("{away}", match.awayTeamName)}
      </Text>
      {mode === "show" ? (
        <ShowCode locale={locale} match={match} onSessionExpired={onSessionExpired} />
      ) : (
        <ScanCodes locale={locale} match={match} onSessionExpired={onSessionExpired} onCheckedIn={onCheckedIn} />
      )}
    </ScrollView>
  );
}

function secondsLeft(token: CheckInToken, now: number): number {
  return Math.max(0, Math.ceil((new Date(token.expiresAt).getTime() - now) / 1000));
}

/** The player's own short-lived code. A new code is fetched when the current one expires. */
function ShowCode({ locale, match, onSessionExpired }: Pick<Props, "locale" | "match" | "onSessionExpired">) {
  const copy = getCopy(locale);
  const { activeTheme } = useSportTheme();
  const [token, setToken] = useState<CheckInToken | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const issued = await issueCheckInToken(match.id);
      setToken(issued);
      setNow(Date.now());
      setError("");
    } catch (caught) {
      if (caught instanceof SessionExpiredError) return onSessionExpired();
      setToken(null);
      setError(errorMessage(caught, copy, copy.teamMatchError));
    } finally {
      setLoading(false);
    }
  }, [copy, match.id, onSessionExpired]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!token) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [token]);

  const remaining = token ? secondsLeft(token, now) : 0;
  useEffect(() => {
    if (token && remaining === 0 && !loading) void refresh();
  }, [loading, refresh, remaining, token]);

  return (
    <AppCard style={styles.card}>
      <Text style={styles.hint}>{copy.qrCheckInShowHint}</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {token ? (
        <>
          <QrCode value={token.token} accessibilityLabel={copy.qrCheckInCodeLabel} />
          <Text style={styles.meta}>{copy.qrCheckInExpiresIn.replace("{seconds}", String(remaining))}</Text>
        </>
      ) : loading ? (
        <ActivityIndicator color={activeTheme.accent} />
      ) : null}
      <PrimaryButton label={copy.qrCheckInRefresh} secondary loading={loading} onPress={() => void refresh()} />
    </AppCard>
  );
}

/** Scans players' codes with the camera, or takes the code text when the camera is not available. */
function ScanCodes({
  locale,
  match,
  onSessionExpired,
  onCheckedIn,
}: Pick<Props, "locale" | "match" | "onSessionExpired" | "onCheckedIn">) {
  const copy = getCopy(locale);
  const [permission, requestPermission] = useCameraPermissions();
  const [manualToken, setManualToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkedIn, setCheckedIn] = useState<TeamMatchRosterEntry | null>(null);
  const [error, setError] = useState("");
  // Camera frames keep arriving while a request runs; handle one code at a time.
  const handling = useRef(false);

  async function submit(token: string) {
    const trimmed = token.trim();
    if (!trimmed || handling.current) return;
    handling.current = true;
    setBusy(true);
    try {
      const entry = await checkInWithQr(match.id, trimmed);
      setCheckedIn(entry);
      setError("");
      setManualToken("");
      onCheckedIn?.(entry);
    } catch (caught) {
      if (caught instanceof SessionExpiredError) {
        onSessionExpired();
        return;
      }
      setCheckedIn(null);
      setError(errorMessage(caught, copy, copy.teamMatchError));
    } finally {
      setBusy(false);
    }
  }

  function scanNext() {
    setCheckedIn(null);
    setError("");
    handling.current = false;
  }

  function onScanned(result: BarcodeScanningResult) {
    void submit(result.data);
  }

  const paused = busy || checkedIn !== null || error !== "";

  return (
    <AppCard style={styles.card}>
      {permission === null ? null : permission.granted ? (
        <>
          <Text style={styles.hint}>{copy.qrCheckInScanHint}</Text>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={paused ? undefined : onScanned}
          />
        </>
      ) : (
        <>
          <Text style={styles.hint}>{copy.qrCheckInCameraPermission}</Text>
          <PrimaryButton label={copy.qrCheckInAllowCamera} secondary onPress={() => void requestPermission()} />
        </>
      )}
      {checkedIn ? (
        <Text accessibilityLiveRegion="polite" style={styles.success}>
          {copy.qrCheckInSuccess.replace("{name}", checkedIn.displayName)}
        </Text>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {checkedIn || error ? <PrimaryButton label={copy.qrCheckInScanAgain} onPress={scanNext} /> : null}
      <TextInput
        value={manualToken}
        onChangeText={setManualToken}
        placeholder={copy.qrCheckInManualToken}
        accessibilityLabel={copy.qrCheckInManualToken}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <PrimaryButton
        label={copy.qrCheckInSubmitManual}
        secondary
        loading={busy}
        disabled={manualToken.trim() === ""}
        onPress={() => {
          handling.current = false;
          void submit(manualToken);
        }}
      />
    </AppCard>
  );
}

const styles = StyleSheet.create({
  screen: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingBottom: 48, gap: 14 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: "#FFFFFF", fontSize: 26, fontWeight: "800" },
  subtitle: { color: "#D1D5DB", fontSize: 16, fontWeight: "700" },
  close: { color: "#A78BFA", fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  card: { gap: 12 },
  camera: { width: "100%", aspectRatio: 1, borderRadius: 12, overflow: "hidden" },
  hint: { color: "#E5E7EB", lineHeight: 20 },
  meta: { color: "#9CA3AF", textAlign: "center" },
  success: { color: "#86EFAC", fontWeight: "700" },
  error: { color: "#FCA5A5" },
});
