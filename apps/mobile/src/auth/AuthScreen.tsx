import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Locale } from "@ekipa/i18n";
import { getCopy } from "@ekipa/i18n";
import {
  ApiError,
  login,
  register,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
} from "../api";

type Props = {
  locale: Locale;
  initialMode?: "login" | "register";
  onAuthenticated: () => void;
  onClose: () => void;
};

type Mode = "login" | "register" | "verify" | "forgot" | "reset";

export function AuthScreen({ locale, initialMode = "login", onAuthenticated, onClose }: Props) {
  const copy = getCopy(locale);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [debugCode, setDebugCode] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submitRegistration() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await register({
        email: email.trim(),
        password,
        username: username.trim(),
        displayName: displayName.trim(),
        locale,
        ageConfirmed,
      });
      setEmail(result.email);
      setDebugCode(result.debugVerificationCode);
      setVerificationCode(result.debugVerificationCode ?? "");
      setMode("verify");
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.status === 503
          ? copy.emailUnavailable
          : copy.authError,
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitLogin() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await login(email.trim(), password);
      onAuthenticated();
    } catch (reason) {
      setError(copy.authError);
    } finally {
      setBusy(false);
    }
  }

  async function submitVerification() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await verifyEmail(email.trim(), verificationCode.trim());
      await login(email.trim(), password);
      onAuthenticated();
    } catch (reason) {
      setError(copy.authError);
    } finally {
      setBusy(false);
    }
  }

  async function submitForgotPassword() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await requestPasswordReset(email.trim());
      setDebugCode(result.debugVerificationCode);
      setVerificationCode(result.debugVerificationCode ?? "");
      setMode("reset");
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.status === 503
          ? copy.emailUnavailable
          : copy.authError,
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitResetPassword() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await resetPassword(email.trim(), verificationCode.trim(), password);
      setPassword("");
      setVerificationCode("");
      setDebugCode(undefined);
      setMode("login");
      setSuccess(copy.passwordResetSuccess);
    } catch {
      setError(copy.authError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.close}>{copy.close}</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>
        {mode === "verify"
          ? copy.verificationTitle
          : mode === "register"
            ? copy.registerTitle
            : mode === "forgot"
              ? copy.forgotPasswordTitle
              : mode === "reset"
                ? copy.resetPasswordTitle
                : mode === "login"
                  ? copy.loginTitle
                  : copy.loginTitle}
      </Text>

      {mode === "verify" || mode === "reset" ? (
        <>
          <Text style={styles.description}>
            {mode === "verify" ? copy.verificationBody : copy.resetPasswordBody}
          </Text>
          {mode === "reset" ? (
            <>
              <Text style={styles.description}>{copy.resetSent}</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder={copy.email}
                placeholderTextColor="#72796b"
                style={styles.input}
                value={email}
              />
            </>
          ) : null}
          {debugCode && (
            <View style={styles.devCode}>
              <Text style={styles.devLabel}>{copy.mockCode}</Text>
              <Text style={styles.devValue}>{debugCode}</Text>
            </View>
          )}
          <TextInput
            autoComplete="one-time-code"
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={setVerificationCode}
            placeholder="000000"
            placeholderTextColor="#72796b"
            style={styles.input}
            value={verificationCode}
          />
          {mode === "reset" ? (
            <TextInput
              autoCapitalize="none"
              autoComplete="new-password"
              onChangeText={setPassword}
              placeholder={copy.newPassword}
              placeholderTextColor="#72796b"
              secureTextEntry
              style={styles.input}
              value={password}
            />
          ) : null}
          <ActionButton
            disabled={
              busy ||
              verificationCode.length !== 6 ||
              (mode === "reset" && (!email || !password))
            }
            label={
              busy
                ? copy.loading
                : mode === "verify"
                  ? copy.verify
                  : copy.resetPassword
            }
            onPress={() =>
              void (mode === "verify" ? submitVerification() : submitResetPassword())
            }
          />
        </>
      ) : (
        <>
          {mode === "forgot" ? (
            <Text style={styles.description}>{copy.forgotPasswordBody}</Text>
          ) : null}
          {mode === "register" && (
            <>
              <TextInput
                autoCapitalize="none"
                autoComplete="username-new"
                onChangeText={setUsername}
                placeholder={copy.username}
                placeholderTextColor="#72796b"
                style={styles.input}
                value={username}
              />
              <TextInput
                autoComplete="name"
                onChangeText={setDisplayName}
                placeholder={copy.displayName}
                placeholderTextColor="#72796b"
                style={styles.input}
                value={displayName}
              />
            </>
          )}
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder={copy.email}
            placeholderTextColor="#72796b"
            style={styles.input}
            value={email}
          />
          {mode === "login" || mode === "register" ? (
            <TextInput
              autoCapitalize="none"
              autoComplete={mode === "register" ? "new-password" : "password"}
              onChangeText={setPassword}
              placeholder={copy.password}
              placeholderTextColor="#72796b"
              secureTextEntry
              style={styles.input}
              value={password}
            />
          ) : null}
          {mode === "register" && (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ageConfirmed }}
              onPress={() => setAgeConfirmed((value) => !value)}
              style={styles.ageRow}
            >
              <View style={[styles.checkbox, ageConfirmed && styles.checkboxChecked]}>
                {ageConfirmed && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={styles.ageText}>{copy.confirmAge}</Text>
            </Pressable>
          )}
          <ActionButton
            disabled={
              busy ||
              !email ||
              ((mode === "login" || mode === "register") && !password) ||
              (mode === "register" && (!username || !displayName || !ageConfirmed))
            }
            label={
              busy
                ? copy.loading
                : mode === "register"
                  ? copy.signUp
                  : mode === "login"
                    ? copy.signIn
                    : copy.sendResetCode
            }
            onPress={() => {
              if (mode === "register") void submitRegistration();
              else if (mode === "login") void submitLogin();
              else void submitForgotPassword();
            }}
          />
          {mode === "login" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setError("");
                setSuccess("");
                setMode("forgot");
              }}
              style={styles.switchMode}
            >
              <Text style={styles.switchText}>{copy.forgotPassword}</Text>
            </Pressable>
          ) : null}
          {mode === "login" || mode === "register" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setError("");
                setSuccess("");
                setMode(mode === "register" ? "login" : "register");
              }}
              style={styles.switchMode}
            >
              <Text style={styles.switchText}>
                {mode === "register" ? copy.switchToLogin : copy.switchToRegister}
              </Text>
            </Pressable>
          ) : mode === "forgot" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setError("");
                setMode("login");
              }}
              style={styles.switchMode}
            >
              <Text style={styles.switchText}>{copy.switchToLogin}</Text>
            </Pressable>
          ) : null}
        </>
      )}

      {success ? (
        <Text accessibilityLiveRegion="polite" style={styles.success}>
          {success}
        </Text>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
}: {
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.submit, disabled && styles.submitDisabled]}
    >
      <Text style={styles.submitText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, backgroundColor: "#11140f", padding: 22, paddingTop: 58 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#f4f6ed", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  close: { color: "#c7f36b", fontSize: 14, fontWeight: "700" },
  title: { color: "#f4f6ed", fontSize: 30, fontWeight: "800", marginTop: 48, marginBottom: 18 },
  description: { color: "#aeb4a3", fontSize: 14, lineHeight: 21, marginBottom: 16 },
  input: {
    backgroundColor: "#1d211a",
    borderColor: "#343a2f",
    borderWidth: 1,
    borderRadius: 13,
    color: "#f4f6ed",
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginBottom: 11,
  },
  ageRow: { flexDirection: "row", alignItems: "center", gap: 11, marginVertical: 9 },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderColor: "#616958",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#c7f36b", borderColor: "#c7f36b" },
  checkmark: { color: "#151a10", fontSize: 15, fontWeight: "900" },
  ageText: { flex: 1, color: "#c1c7b8", fontSize: 13, lineHeight: 19 },
  submit: {
    backgroundColor: "#c7f36b",
    alignItems: "center",
    borderRadius: 13,
    paddingVertical: 15,
    marginTop: 14,
  },
  submitDisabled: { opacity: 0.55 },
  submitText: { color: "#151a10", fontSize: 15, fontWeight: "800" },
  switchMode: { alignItems: "center", paddingVertical: 20 },
  switchText: { color: "#c7f36b", fontSize: 13, fontWeight: "700" },
  devCode: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#52663a",
    backgroundColor: "#20291a",
    padding: 13,
    marginBottom: 13,
  },
  devLabel: { color: "#aeb4a3", fontSize: 11 },
  devValue: { color: "#c7f36b", fontSize: 22, fontWeight: "800", letterSpacing: 4, marginTop: 5 },
  error: { color: "#ff9d8e", fontSize: 13, lineHeight: 19, marginTop: 15 },
  success: { color: "#c7f36b", fontSize: 13, lineHeight: 19, marginTop: 15 },
});
