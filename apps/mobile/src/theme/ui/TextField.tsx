import { useState, type Ref } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { useFontsReady } from "../fonts";
import { fill } from "../format";
import { color, control, iconSize, radius, space, textColor, textStyle } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type TextFieldProps = Omit<
  TextInputProps,
  "style" | "placeholderTextColor" | "accessibilityLabel" | "accessibilityHint" | "secureTextEntry" | "editable"
> & {
  /** Always visible above the field and used as the accessibility label. */
  label: string;
  locale: Locale;
  /** Required is the default and gets no marker; optional fields add "(optional)" after the label. */
  optional?: boolean;
  /** Format rules stated before the user types (caption under the field). */
  helper?: string;
  /** Replaces the helper: what is wrong and how to fix it. Turns the border red (2 px). */
  error?: string;
  /** "auto" (default) shows the counter from 80% of `maxLength`; "always" for bio and description. */
  showCounter?: "auto" | "always" | "never";
  /** Adds a 44 × 44 show/hide button with a spoken label. */
  secureTextEntry?: boolean;
  /** Sunken fill with a dashed border. */
  disabled?: boolean;
  /** Sunken fill, no border. */
  readOnly?: boolean;
  inputRef?: Ref<TextInputInstance>;
};

/**
 * Text input (spec 6.3): label, field, helper or error, counter. Placeholders are examples, never labels.
 */
export function TextField({
  label,
  locale,
  optional = false,
  helper,
  error,
  showCounter = "auto",
  secureTextEntry = false,
  disabled = false,
  readOnly = false,
  inputRef,
  multiline,
  maxLength,
  value,
  onFocus,
  onBlur,
  testID,
  ...inputProps
}: TextFieldProps) {
  const ui = getCopy(locale).ui;
  const fontsReady = useFontsReady();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const length = value?.length ?? 0;
  const counterVisible =
    maxLength !== undefined &&
    (showCounter === "always" || (showCounter === "auto" && length >= Math.ceil(maxLength * 0.8)));
  const overLimit = maxLength !== undefined && length > maxLength;
  const message = error ?? helper;
  const hint = [error ?? helper, counterVisible && maxLength !== undefined ? fill(ui.counterA11y, { count: length, max: maxLength }) : null]
    .filter((part): part is string => Boolean(part))
    .join(". ");

  const borderColor = error
    ? color.status.error.fg
    : focused
      ? color.focus
      : color.borderStrong;
  const borderWidth = error || focused ? control.focusWidth : control.borderWidth;

  return (
    <View style={styles.wrapper} testID={testID}>
      <AppText variant="label" nativeID={testID ? `${testID}-label` : undefined}>
        {label}
        {optional ? (
          <AppText variant="label" color="textTertiary">
            {` ${ui.optional}`}
          </AppText>
        ) : null}
      </AppText>
      <View
        style={[
          styles.field,
          multiline ? styles.multiline : null,
          readOnly
            ? styles.readOnly
            : disabled
              ? styles.disabled
              : { borderColor, borderWidth, backgroundColor: color.surface },
          // Keep the text from shifting when the border grows from 1 to 2 px.
          !readOnly && !disabled && borderWidth === control.focusWidth ? styles.thickPadding : null,
        ]}
      >
        <TextInput
          {...inputProps}
          ref={inputRef}
          testID={testID ? `${testID}-input` : undefined}
          value={value}
          multiline={multiline}
          maxLength={maxLength}
          editable={!disabled && !readOnly}
          secureTextEntry={secureTextEntry && hidden}
          accessibilityLabel={optional ? `${label} ${ui.optional}` : label}
          accessibilityHint={hint || undefined}
          accessibilityState={{ disabled: disabled || readOnly }}
          placeholderTextColor={color.textTertiary}
          selectionColor={color.focus}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            textStyle("bodyLarge", fontsReady),
            styles.input,
            multiline ? styles.inputMultiline : styles.inputSingle,
            { color: disabled ? color.textDisabled : color.text },
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? ui.showPassword : ui.hidePassword}
            onPress={() => setHidden((current) => !current)}
            style={({ pressed }) => [styles.toggle, pressed ? styles.togglePressed : null]}
            testID={testID ? `${testID}-toggle` : undefined}
          >
            <Icon name={hidden ? "show" : "hide"} size={iconSize.header} color={textColor.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {message || counterVisible ? (
        <View style={styles.helperRow}>
          {message ? (
            <View style={styles.message}>
              {error ? <Icon name="error" size={iconSize.inline} color={textColor.error} /> : null}
              <AppText
                variant="caption"
                color={error ? "error" : "textSecondary"}
                style={styles.messageText}
                accessibilityLiveRegion={error ? "polite" : "none"}
                testID={testID ? `${testID}-${error ? "error" : "helper"}` : undefined}
              >
                {message}
              </AppText>
            </View>
          ) : (
            <View style={styles.message} />
          )}
          {counterVisible && maxLength !== undefined ? (
            <AppText variant="caption" color={overLimit ? "error" : "textTertiary"} importantForAccessibility="no">
              {`${length}/${maxLength}`}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[2] },
  field: {
    minHeight: control.inputHeight,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.sm,
    paddingLeft: space[4],
  },
  thickPadding: { paddingLeft: space[4] - 1 },
  multiline: { minHeight: control.inputMultilineMin, maxHeight: control.inputMultilineMax, alignItems: "flex-start" },
  disabled: {
    backgroundColor: color.sunken,
    borderColor: color.borderStrong,
    borderWidth: control.borderWidth,
    borderStyle: "dashed",
  },
  readOnly: { backgroundColor: color.sunken, borderWidth: 0 },
  input: { flex: 1, paddingRight: space[4] },
  inputSingle: { paddingVertical: space[3], lineHeight: undefined },
  inputMultiline: { paddingVertical: space[3], textAlignVertical: "top", minHeight: control.inputMultilineMin },
  toggle: {
    width: control.iconButton,
    height: control.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  togglePressed: { backgroundColor: color.sunken },
  helperRow: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  message: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: space[1] },
  messageText: { flex: 1 },
});
