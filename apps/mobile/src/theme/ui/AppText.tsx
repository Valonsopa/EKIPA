import { Text, type StyleProp, type TextProps, type TextStyle } from "react-native";
import { useFontsReady } from "../fonts";
import { textColor, textStyle, typeScale, type TextColorName, type TypeVariant } from "../tokens";

export type AppTextProps = Omit<TextProps, "style" | "maxFontSizeMultiplier"> & {
  /** A step of the type scale (spec 3.2). Default `body`. */
  variant?: TypeVariant;
  /** A text colour token name. Default `text` (ink). */
  color?: TextColorName;
  /** Strike through (cancelled match time). */
  strike?: boolean;
  align?: TextStyle["textAlign"];
  /** Layout-only overrides (margins, flex). Do not set colours, sizes or fonts here. */
  style?: StyleProp<TextStyle>;
};

/**
 * All text in the app. Applies the family, size, line-height, tracking, case and tabular numerals of the
 * variant and caps `maxFontSizeMultiplier` where the spec caps it. Never sets fontWeight with custom fonts.
 */
export function AppText({ variant = "body", color = "text", strike = false, align, style, ...rest }: AppTextProps) {
  const fontsReady = useFontsReady();
  const cap = typeScale[variant].maxFontSizeMultiplier;
  return (
    <Text
      {...rest}
      allowFontScaling
      maxFontSizeMultiplier={cap > 0 ? cap : 0}
      style={[
        textStyle(variant, fontsReady),
        { color: textColor[color] },
        strike ? { textDecorationLine: "line-through" } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
