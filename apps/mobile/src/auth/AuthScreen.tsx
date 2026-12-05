import { useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { login, register, requestPasswordReset, resendVerification, resetPassword, verifyEmail } from "../api";
import { LinearGradient } from "expo-linear-gradient";
import { PitchRing } from "./PitchRing";
import { WelcomeWallpaper } from "./WelcomeHero";
import { LOCALES, LOCALE_FLAGS } from "../i18n/locale";
import { describeError, isEmailNotVerified } from "../i18n/errorMessages";
import {
  AppText,
  Banner,
  DateField,
  Button,
  Icon,
  InlineMessage,
  Screen,
  SegmentedControl,
  TextField,
  color,
  control,
  fill,
  iconSize,
  elevation,
  gradient,
  radius,
  space,
  textColor,
  touch,
  useToast,
} from "../theme";

export type AuthStep = "welcome" | "signIn" | "signUp" | "verify" | "forgot" | "reset";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const CODE_PATTERN = /^[0-9]{6}$/;
export const PASSWORD_MIN = 8;

/** The latest birthday that makes someone 18 today. */
export function latestBirthday(now: Date = new Date()): Date {
  return new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
}

/** True when someone born on `iso` (`YYYY-MM-DD`) is at least 18 today. */
export function isAtLeast18(iso: string, now: Date = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return false;
  const born = new Date(Date.UTC(+match[1] + 18, +match[2] - 1, +match[3]));
  return born <= new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}
const RESEND_COOLDOWN_SECONDS = 60;

type Props = {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  onSignedIn: () => void;
  notice?: "sessionExpired" | "storage" | null;
  initialStep?: AuthStep;
};

type Errors = Partial<Record<"email" | "password" | "username" | "displayName" | "age" | "code", string>>;

/**
 * Welcome, sign up, verify email (with resend), sign in, forgot and reset password. Every step is a full screen
 * with a fixed header; sign-in lands on Home.
 */
export function AuthFlow({ locale, onChangeLocale, onSignedIn, notice = null, initialStep = "welcome" }: Props) {
  const copy = getCopy(locale);
  const t = copy.auth;
  const toast = useToast();
  const [step, setStep] = useState<AuthStep>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function go(next: AuthStep) {
    setErrors({});
    setFormError(null);
    if (next !== "verify") setInfo(null);
    // Nothing typed in one flow follows the person into another: the password typed on Sign in must not show up
    // as the new password of the reset flow (Verify keeps it, to sign in right after the code is accepted).
    if (next === "welcome" || next === "forgot" || next === "reset") setPassword("");
    if (next === "forgot") setCode("");
    setStep(next);
  }

  // Android back goes to the previous auth step; from Welcome it leaves the app as usual.
  useEffect(() => {
    const parent: Partial<Record<AuthStep, AuthStep>> = {
      signIn: "welcome",
      signUp: "welcome",
      verify: "signIn",
      forgot: "signIn",
      reset: "forgot",
    };
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      const target = parent[step];
      if (!target) return false;
      go(target);
      return true;
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // An error goes away as soon as its field is corrected, not at the next submit. Only errors already shown are
  // re-checked, so a field the person has not reached yet stays quiet.
  useEffect(() => {
    setFormError(null);
    setErrors((current) => {
      const shown = Object.keys(current) as (keyof Errors)[];
      if (shown.length === 0) return current;
      const still: Errors = {};
      if (step === "signIn" || step === "signUp" || step === "forgot") checkEmail(still);
      if (step === "signIn" && password.length === 0) still.password = copy.errors.fieldRequired;
      if ((step === "signUp" || step === "reset") && password.length < PASSWORD_MIN) still.password = t.passwordShort;
      if (step === "signUp") {
        if (!USERNAME_PATTERN.test(username.trim())) still.username = t.usernameInvalid;
        if (!displayName.trim()) still.displayName = t.displayNameRequired;
        if (!dateOfBirth) still.age = t.dobRequired;
        else if (!isAtLeast18(dateOfBirth)) still.age = t.dobTooYoung;
      }
      if ((step === "verify" || step === "reset") && !CODE_PATTERN.test(code.trim())) still.code = t.codeInvalid;
      const next: Errors = {};
      for (const field of shown) if (still[field]) next[field] = current[field];
      return Object.keys(next).length === shown.length ? current : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, password, username, displayName, dateOfBirth, code]);

  function fail(reason: unknown, fallback: string) {
    const described = describeError(reason, copy, fallback);
    const fieldErrors: Errors = {};
    for (const [field, message] of Object.entries(described.fieldErrors)) {
      if (field === "newPassword") fieldErrors.password = message;
      else if (field === "ageConfirmed" || field === "dateOfBirth") fieldErrors.age = message;
      else if (field in { email: 1, password: 1, username: 1, displayName: 1, code: 1 }) fieldErrors[field as keyof Errors] = message;
    }
    if (described.fieldErrors && Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
    if (reason && typeof reason === "object" && "code" in reason) {
      const code = (reason as { code?: string }).code;
      if (code === "EMAIL_TAKEN") return setErrors({ email: copy.errors.emailTaken });
      if (code === "USERNAME_TAKEN") return setErrors({ username: copy.errors.usernameTaken });
      if (code === "VERIFICATION_CODE_INVALID" || code === "RESET_CODE_INVALID") return setErrors({ code: described.message });
    }
    setFormError(described.message);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFormError(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  function checkEmail(next: Errors) {
    if (!EMAIL_PATTERN.test(email.trim())) next.email = t.emailInvalid;
  }

  async function submitSignIn() {
    const next: Errors = {};
    checkEmail(next);
    if (password.length === 0) next.password = copy.errors.fieldRequired;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    await run(async () => {
      try {
        await login(email.trim(), password);
        onSignedIn();
      } catch (reason) {
        if (isEmailNotVerified(reason)) {
          setInfo(t.unverified);
          go("verify");
          return;
        }
        fail(reason, t.signInFailed);
      }
    });
  }

  async function submitSignUp() {
    const next: Errors = {};
    checkEmail(next);
    if (password.length < PASSWORD_MIN) next.password = t.passwordShort;
    if (!USERNAME_PATTERN.test(username.trim())) next.username = t.usernameInvalid;
    if (!displayName.trim()) next.displayName = t.displayNameRequired;
    if (!dateOfBirth) next.age = t.dobRequired;
    else if (!isAtLeast18(dateOfBirth)) next.age = t.dobTooYoung;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    await run(async () => {
      try {
        const result = await register({
          email: email.trim(),
          password,
          username: username.trim(),
          displayName: displayName.trim(),
          locale,
          ageConfirmed: true,
          dateOfBirth,
        });
        setDevCode(result.debugVerificationCode);
        setCode(result.debugVerificationCode ?? "");
        setCooldown(RESEND_COOLDOWN_SECONDS);
        go("verify");
      } catch (reason) {
        fail(reason, t.signUpFailed);
      }
    });
  }

  async function submitVerify() {
    if (!CODE_PATTERN.test(code.trim())) {
      setErrors({ code: t.codeInvalid });
      return;
    }
    setErrors({});
    await run(async () => {
      try {
        await verifyEmail(email.trim(), code.trim());
        if (password) {
          await login(email.trim(), password);
          onSignedIn();
          return;
        }
        go("signIn");
        setInfo(t.verified);
      } catch (reason) {
        fail(reason, copy.errors.verificationCodeInvalid);
      }
    });
  }

  async function resend() {
    setResendBusy(true);
    setFormError(null);
    try {
      const result = await resendVerification(email.trim());
      setDevCode(result.debugVerificationCode);
      if (result.debugVerificationCode) setCode(result.debugVerificationCode);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.show(t.resent);
    } catch (reason) {
      fail(reason, copy.errors.generic);
    } finally {
      setResendBusy(false);
    }
  }

  async function submitForgot() {
    const next: Errors = {};
    checkEmail(next);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    await run(async () => {
      try {
        const result = await requestPasswordReset(email.trim());
        setDevCode(result.debugVerificationCode);
        setCode(result.debugVerificationCode ?? "");
        go("reset");
      } catch (reason) {
        fail(reason, copy.errors.generic);
      }
    });
  }

  async function submitReset() {
    const next: Errors = {};
    if (!CODE_PATTERN.test(code.trim())) next.code = t.codeInvalid;
    if (password.length < PASSWORD_MIN) next.password = t.passwordShort;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    await run(async () => {
      try {
        await resetPassword(email.trim(), code.trim(), password);
        setPassword("");
        go("signIn");
        setInfo(t.resetDone);
      } catch (reason) {
        fail(reason, copy.errors.generic);
      }
    });
  }

  const languageSwitch = (
    <View style={styles.flags} accessibilityRole="tablist" accessibilityLabel={copy.nav.languageTitle} testID="language-switch">
      {LOCALES.map((value) => {
        const selected = value === locale;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityLabel={copy.nav.languageEndonyms[value]}
            accessibilityState={{ selected }}
            onPress={() => onChangeLocale(value)}
            hitSlop={8}
            style={[styles.flag, selected ? styles.flagSelected : null]}
          >
            <AppText style={styles.flagGlyph}>{LOCALE_FLAGS[value]}</AppText>
          </Pressable>
        );
      })}
    </View>
  );

  const noticeBanner =
    step === "welcome" && notice ? (
      <Banner
        tone="info"
        locale={locale}
        message={notice === "storage" ? copy.nav.sessionStorageError : copy.errors.unauthenticated}
      />
    ) : null;
  const errorBanner = formError ? <Banner tone="error" locale={locale} message={formError} testID="auth-error" /> : null;
  const infoBanner = info ? <Banner tone={step === "verify" ? "warning" : "success"} locale={locale} message={info} /> : null;
  const devCodeLine = devCode ? (
    <AppText variant="caption" color="textSecondary">
      {fill(t.devCode, { code: devCode })}
    </AppText>
  ) : null;

  if (step === "welcome") {
    return (
      <Screen bottom="safeArea" scroll={false} backdrop={<WelcomeWallpaper />} breathing contentStyle={styles.welcomeFrame} testID="auth-welcome">
        <View style={styles.welcomeTop}>
          {noticeBanner}
          <View style={styles.logo}>
            <PitchRing size={104} />
          </View>
          <AppText variant="wordmark" style={styles.name} accessibilityRole="header">
            EKIPA
          </AppText>
          <AppText variant="bodyLarge" color="textSecondary" style={styles.center}>
            {t.welcomeHook}
          </AppText>
        </View>
        <View style={styles.spacer} />
        <View style={styles.actions}>
          {info ? <Banner tone="warning" locale={locale} message={info} testID="auth-social-soon" /> : null}
          <View style={styles.socialRow}>
            <SocialButton icon="apple" label={t.providerApple} a11y={t.continueApple} onPress={() => setInfo(fill(t.socialSoon, { provider: t.providerApple }))} testID="welcome-apple" />
            <SocialButton icon="google" label={t.providerGoogle} a11y={t.continueGoogle} onPress={() => setInfo(fill(t.socialSoon, { provider: t.providerGoogle }))} testID="welcome-google" />
            <SocialButton icon="steam" label={t.providerSteam} a11y={t.continueSteam} onPress={() => setInfo(fill(t.socialSoon, { provider: t.providerSteam }))} testID="welcome-steam" />
          </View>
          <Button tone="green" icon="email" label={t.createAccount} onPress={() => go("signUp")} testID="welcome-sign-up" />
          <Button variant="tertiary" label={t.signIn} onPress={() => go("signIn")} testID="welcome-sign-in" />
          {languageSwitch}
        </View>
      </Screen>
    );
  }

  const back = (target: AuthStep, parent: string) => ({
    onPress: () => go(target),
    accessibilityLabel: fill(copy.ui.backTo, { parent }),
  });

  if (step === "signIn") {
    return (
      <Screen header={{ title: t.signInTitle, back: back("welcome", t.welcome) }} bottom="safeArea" keyboardAvoiding testID="auth-sign-in">
        <View style={styles.form}>
          {infoBanner}
          {errorBanner}
          <TextField
            label={t.emailLabel}
            locale={locale}
            value={email}
            onChangeText={setEmail}
            placeholder={t.emailPlaceholder}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            error={errors.email}
            testID="sign-in-email"
          />
          <TextField
            label={t.passwordLabel}
            locale={locale}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            error={errors.password}
            testID="sign-in-password"
          />
          <Button label={t.signIn} onPress={submitSignIn} loading={busy} loadingLabel={t.signingIn} testID="sign-in-submit" />
          <Button variant="tertiary" label={t.forgotLink} onPress={() => go("forgot")} />
          <View style={styles.switchRow}>
            <AppText color="textSecondary">{t.noAccount}</AppText>
            <Button variant="tertiary" size="sm" fullWidth={false} label={t.createAccount} onPress={() => go("signUp")} />
          </View>
        </View>
      </Screen>
    );
  }

  if (step === "signUp") {
    return (
      <Screen header={{ title: t.signUpTitle, back: back("welcome", t.welcome) }} bottom="safeArea" keyboardAvoiding testID="auth-sign-up">
        <View style={styles.form}>
          {errorBanner}
          <TextField
            label={t.emailLabel}
            locale={locale}
            value={email}
            onChangeText={setEmail}
            placeholder={t.emailPlaceholder}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            error={errors.email}
            testID="sign-up-email"
          />
          <TextField
            label={t.passwordLabel}
            locale={locale}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            helper={t.passwordHelper}
            maxLength={72}
            showCounter="never"
            error={errors.password}
            testID="sign-up-password"
          />
          <TextField
            label={t.usernameLabel}
            locale={locale}
            value={username}
            onChangeText={setUsername}
            placeholder={t.usernamePlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            helper={t.usernameHelper}
            maxLength={30}
            error={errors.username}
            testID="sign-up-username"
          />
          <TextField
            label={t.displayNameLabel}
            locale={locale}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder={t.displayNamePlaceholder}
            helper={t.displayNameHelper}
            maxLength={80}
            error={errors.displayName}
            testID="sign-up-display-name"
          />
          <DateField
            label={t.dobLabel}
            value={dateOfBirth}
            onChange={setDateOfBirth}
            locale={locale}
            placeholder={t.dobPlaceholder}
            helper={t.dobHelper}
            error={errors.age}
            dialog={{ title: t.dobPickerTitle, close: t.dobClose, month: t.dobMonth, day: t.dobDay, year: t.dobYear }}
            maxDate={latestBirthday()}
            testID="sign-up-dob"
          />
          <Button label={t.createAccount} onPress={submitSignUp} loading={busy} loadingLabel={t.creating} testID="sign-up-submit" />
          <View style={styles.switchRow}>
            <AppText color="textSecondary">{t.haveAccount}</AppText>
            <Button variant="tertiary" size="sm" fullWidth={false} label={t.signIn} onPress={() => go("signIn")} />
          </View>
        </View>
      </Screen>
    );
  }

  if (step === "verify") {
    return (
      <Screen header={{ title: t.verifyTitle, back: back("signIn", t.signInTitle) }} bottom="safeArea" keyboardAvoiding testID="auth-verify">
        <View style={styles.form}>
          {infoBanner}
          {errorBanner}
          {/* The address sits on its own line: a full stop after it used to wrap alone onto the next line. */}
          <View style={styles.verifyIntro}>
            <AppText>{t.verifyBody}</AppText>
            {email.trim() ? <AppText variant="bodyStrong">{email.trim()}</AppText> : null}
          </View>
          {email.trim() ? null : (
            <TextField
              label={t.emailLabel}
              locale={locale}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              error={errors.email}
            />
          )}
          <TextField
            label={t.codeLabel}
            locale={locale}
            value={code}
            onChangeText={(value) => setCode(value.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            showCounter="never"
            helper={t.codeHelper}
            error={errors.code}
            testID="verify-code"
          />
          {devCodeLine}
          <Button label={t.verifyButton} onPress={submitVerify} loading={busy} loadingLabel={t.verifying} testID="verify-submit" />
          <Button
            variant="secondary"
            label={cooldown > 0 ? fill(t.resendIn, { seconds: cooldown }) : t.resend}
            onPress={resend}
            disabled={cooldown > 0 || !EMAIL_PATTERN.test(email.trim())}
            disabledReason={cooldown > 0 ? fill(t.resendIn, { seconds: cooldown }) : t.emailInvalid}
            loading={resendBusy}
            loadingLabel={t.sending}
            testID="verify-resend"
          />
        </View>
      </Screen>
    );
  }

  if (step === "forgot") {
    return (
      <Screen header={{ title: t.forgotTitle, back: back("signIn", t.signInTitle) }} bottom="safeArea" keyboardAvoiding testID="auth-forgot">
        <View style={styles.form}>
          {errorBanner}
          <AppText>{t.forgotBody}</AppText>
          <TextField
            label={t.emailLabel}
            locale={locale}
            value={email}
            onChangeText={setEmail}
            placeholder={t.emailPlaceholder}
            autoCapitalize="none"
            keyboardType="email-address"
            error={errors.email}
            testID="forgot-email"
          />
          <Button label={t.sendCode} onPress={submitForgot} loading={busy} loadingLabel={t.sending} testID="forgot-submit" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen header={{ title: t.resetTitle, back: back("forgot", t.forgotTitle) }} bottom="safeArea" keyboardAvoiding testID="auth-reset">
      <View style={styles.form}>
        {errorBanner}
        <AppText>{t.resetBody}</AppText>
        <TextField
          label={t.codeLabel}
          locale={locale}
          value={code}
          onChangeText={(value) => setCode(value.replace(/[^0-9]/g, ""))}
          keyboardType="number-pad"
          maxLength={6}
          showCounter="never"
          helper={t.codeHelper}
          error={errors.code}
          testID="reset-code"
        />
        {devCodeLine}
        <TextField
          label={t.newPasswordLabel}
          locale={locale}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          helper={t.passwordHelper}
          error={errors.password}
          testID="reset-password"
        />
        <Button label={t.resetButton} onPress={submitReset} loading={busy} loadingLabel={t.saving} testID="reset-submit" />
      </View>
    </Screen>
  );
}

/** A 44 pt checkbox row with its label (age confirmation). */
function SocialButton({ icon, label, a11y, onPress, testID }: { icon: "apple" | "google" | "steam"; label: string; a11y: string; onPress: () => void; testID: string }) {
  return (
    <View style={styles.socialCell}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [styles.social, pressed ? styles.socialPressed : null]}
      >
        <LinearGradient pointerEvents="none" colors={gradient.glassUp} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        <Icon name={icon} size={20} color={textColor.text} />
        <AppText variant="button" align="center">
          {label}
        </AppText>
      </Pressable>
    </View>
  );
}

export function Checkbox({ label, checked, onToggle, error }: { label: string; checked: boolean; onToggle: () => void; error?: string }) {
  return (
    <View style={styles.checkboxWrap}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        accessibilityHint={error}
        onPress={onToggle}
        style={styles.checkboxRow}
        testID="age-checkbox"
      >
        <View style={[styles.box, checked ? styles.boxChecked : null, error ? styles.boxError : null]}>
          {checked ? <Icon name="check" size={iconSize.inline} color={color.textInverse} /> : null}
        </View>
        <AppText style={styles.checkboxLabel}>{label}</AppText>
      </Pressable>
      {error ? <InlineMessage tone="error" message={error} testID="age-checkbox-error" /> : null}
    </View>
  );
}

const BOX_SIZE = iconSize.header;

const styles = StyleSheet.create({
  welcomeFrame: { paddingHorizontal: space[5], paddingTop: space[4], paddingBottom: space[8], gap: space[4] },
  welcomeTop: { gap: space[2], alignItems: "stretch" },
  center: { textAlign: "center" },
  logo: { alignSelf: "center", marginTop: space[8], marginBottom: space[1] },
  spacer: { flex: 1 },
  name: { textAlign: "center", fontSize: 46, lineHeight: 52, letterSpacing: 4 },
  flags: { flexDirection: "row", justifyContent: "center", gap: space[3] },
  flag: { width: 44, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.glassBorder, backgroundColor: color.glass },
  flagSelected: { borderColor: color.text, backgroundColor: color.glassStrong },
  flagGlyph: { fontSize: 20, lineHeight: 26 },
  actions: { gap: space[3] },
  socialCell: { flex: 1 },
  social: { minHeight: 48, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: gradient.glassEdge, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2] },
  socialPressed: { opacity: 0.75 },
  socialRow: { flexDirection: "row", gap: space[2] },
  language: { gap: space[2], marginTop: space[6] },
  form: { gap: space[4], paddingTop: space[2] },
  verifyIntro: { gap: space[1] },
  switchRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
  checkboxWrap: { gap: space[1] },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: touch.min },
  checkboxLabel: { flex: 1 },
  box: {
    width: BOX_SIZE,
    height: BOX_SIZE,
    borderRadius: radius.sm,
    borderWidth: control.focusWidth,
    borderColor: color.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.surface,
  },
  boxChecked: { backgroundColor: color.text, borderColor: color.text },
  boxError: { borderColor: textColor.error },
});
