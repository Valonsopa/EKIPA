import { useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
  Platform,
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
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";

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
  const [passwordVisible, setPasswordVisible] = useState(false);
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
    <KeyboardAvoidingView
      style={styles.keyboardStage}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.brand}>
            <MaterialCommunityIcons name="lightning-bolt" size={23} color="#A78BFA" />
            <View>
              <Text style={styles.wordmark}>EKIPA</Text>
              <Text style={styles.tagline}>{copy.tagline}</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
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
            <View style={styles.passwordRow}>
              <TextInput
                autoCapitalize="none"
                autoComplete="new-password"
                onChangeText={setPassword}
                placeholder={copy.newPassword}
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!passwordVisible}
                style={[styles.input, styles.passwordInput]}
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? copy.hidePassword : copy.showPassword}
                onPress={() => setPasswordVisible((visible) => !visible)}
                style={styles.visibilityButton}
              >
                <MaterialCommunityIcons
                  name={passwordVisible ? "eye-off-outline" : "eye-outline"}
                  size={21}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>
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
            <View style={styles.passwordRow}>
              <TextInput
                autoCapitalize="none"
                autoComplete={mode === "register" ? "new-password" : "password"}
                onChangeText={setPassword}
                placeholder={copy.password}
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!passwordVisible}
                style={[styles.input, styles.passwordInput]}
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? copy.hidePassword : copy.showPassword}
                onPress={() => setPasswordVisible((visible) => !visible)}
                style={styles.visibilityButton}
              >
                <MaterialCommunityIcons
                  name={passwordVisible ? "eye-off-outline" : "eye-outline"}
                  size={21}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>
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
    </KeyboardAvoidingView>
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
    <PrimaryButton
      label={label}
      onPress={onPress}
      disabled={disabled}
      accentOverride="#A78BFA"
      style={styles.submit}
    />
  );
}

const styles = StyleSheet.create({
  keyboardStage: { flex: 1 },
  scroll: { flex: 1 },
  screen: { width: "100%", maxWidth: 520, alignSelf: "center", flexGrow: 1, backgroundColor: "transparent", padding: 22, paddingTop: 28, paddingBottom: 40 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 7 },
  wordmark: { color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  tagline: { color: "#9CA3AF", fontSize: 10, marginTop: 2 },
  closeButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  close: { color: "#A78BFA", fontSize: 14, fontWeight: "700" },
  title: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", marginTop: 42, marginBottom: 18 },
  description: { color: "#9CA3AF", fontSize: 14, lineHeight: 21, marginBottom: 16 },
  input: {
    minHeight: 48,
    backgroundColor: "#141D29",
    borderColor: "#344153",
    borderWidth: 1,
    borderRadius: 13,
    color: "#FFFFFF",
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginBottom: 11,
  },
  passwordRow: { flexDirection: "row", alignItems: "center", marginBottom: 11 },
  passwordInput: { flex: 1, marginBottom: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  visibilityButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", backgroundColor: "#141D29", borderColor: "#344153", borderWidth: 1, borderLeftWidth: 0, borderTopRightRadius: 13, borderBottomRightRadius: 13, marginBottom: 0 },
  ageRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 11, marginVertical: 9 },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderColor: "#64748B",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#A78BFA", borderColor: "#A78BFA" },
  checkmark: { color: "#080D16", fontSize: 15, fontWeight: "900" },
  ageText: { flex: 1, color: "#D1D5DB", fontSize: 13, lineHeight: 19 },
  submit: {
    minHeight: 48,
    borderRadius: 13,
    paddingVertical: 15,
    marginTop: 14,
  },
  switchMode: { minHeight: 48, alignItems: "center", justifyContent: "center", paddingVertical: 12 },
  switchText: { color: "#A78BFA", fontSize: 13, fontWeight: "700" },
  devCode: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#51407A",
    backgroundColor: "#211B39",
    padding: 13,
    marginBottom: 13,
  },
  devLabel: { color: "#9CA3AF", fontSize: 11 },
  devValue: { color: "#A78BFA", fontSize: 22, fontWeight: "800", letterSpacing: 4, marginTop: 5 },
  error: { color: "#FCA5A5", fontSize: 13, lineHeight: 19, marginTop: 15 },
  success: { color: "#4ADE80", fontSize: 13, lineHeight: 19, marginTop: 15 },
});
