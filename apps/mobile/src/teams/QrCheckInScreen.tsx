import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { AppText, Button, InlineMessage, LoadingState, Screen, TextField, fill, radius, space } from "../theme";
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
    <Screen
      header={{ title: copy.qrCheckInTitle, back: { onPress: onClose, accessibilityLabel: fill(copy.ui.backTo, { parent: copy.nav.teamMatches }) } }}
      bottom="safeArea"
      keyboardAvoiding
      testID="qr-check-in"
    >
      <View style={styles.card}>
        <AppText variant="bodyStrong">{fill(copy.teamMatchVersus, { home: match.homeTeamName, away: match.awayTeamName })}</AppText>
        {mode === "show" ? (
          <ShowCode locale={locale} match={match} onSessionExpired={onSessionExpired} />
        ) : (
          <ScanCodes locale={locale} match={match} onSessionExpired={onSessionExpired} onCheckedIn={onCheckedIn} />
        )}
      </View>
    </Screen>
  );
}

function secondsLeft(token: CheckInToken, now: number): number {
  return Math.max(0, Math.ceil((new Date(token.expiresAt).getTime() - now) / 1000));
}

/** The player's own short-lived code. A new code is fetched when the current one expires. */
function ShowCode({ locale, match, onSessionExpired }: Pick<Props, "locale" | "match" | "onSessionExpired">) {
  const copy = getCopy(locale);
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
    <View style={styles.card}>
      <AppText>{copy.qrCheckInShowHint}</AppText>
      {error ? <InlineMessage tone="error" message={error} /> : null}
      {token ? (
        <>
          <QrCode value={token.token} accessibilityLabel={copy.qrCheckInCodeLabel} />
          <AppText align="center" color="textSecondary">
            {fill(copy.qrCheckInExpiresIn, { seconds: remaining })}
          </AppText>
        </>
      ) : loading ? (
        <LoadingState locale={locale} rows={1} />
      ) : null}
      <Button variant="secondary" label={copy.qrCheckInRefresh} loading={loading} onPress={() => void refresh()} />
    </View>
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
  const [manualError, setManualError] = useState<string | undefined>();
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
    <View style={styles.card}>
      {permission === null ? null : permission.granted ? (
        <>
          <AppText>{copy.qrCheckInScanHint}</AppText>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={paused ? undefined : onScanned}
          />
        </>
      ) : (
        <>
          <AppText>{copy.qrCheckInCameraPermission}</AppText>
          <Button variant="secondary" label={copy.qrCheckInAllowCamera} onPress={() => void requestPermission()} />
        </>
      )}
      {checkedIn ? <InlineMessage tone="success" message={fill(copy.qrCheckInSuccess, { name: checkedIn.displayName })} /> : null}
      {error ? <InlineMessage tone="error" message={error} /> : null}
      {checkedIn || error ? <Button label={copy.qrCheckInScanAgain} onPress={scanNext} /> : null}
      <TextField
        label={copy.qrCheckInManualToken}
        locale={locale}
        value={manualToken}
        onChangeText={setManualToken}
        autoCapitalize="none"
        autoCorrect={false}
        error={manualError}
      />
      <Button
        variant="secondary"
        label={copy.qrCheckInSubmitManual}
        loading={busy}
        onPress={() => {
          if (manualToken.trim() === "") {
            setManualError(copy.errors.fieldRequired);
            return;
          }
          setManualError(undefined);
          handling.current = false;
          void submit(manualToken);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], paddingTop: space[2] },
  camera: { width: "100%", aspectRatio: 1, borderRadius: radius.md, overflow: "hidden" },
});
