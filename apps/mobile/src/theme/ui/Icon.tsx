import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ICONS, type IconName } from "../icons";
import { color as colors, iconSize } from "../tokens";

export type IconProps = {
  name: IconName;
  /** Spec 7 sizes: 12 badge, 14 sport tag, 16 inline, 20 button/banner, 24 header/tab, 32 empty state. */
  size?: number;
  /** A colour token value (from `color` / `textColor` in tokens.ts). Defaults to ink. */
  color?: string;
  /** Set only when the icon carries meaning on its own; otherwise it is decorative and hidden. */
  accessibilityLabel?: string;
  testID?: string;
};

/** The only way screens render an icon. One family (MaterialCommunityIcons), allowlisted names only. */
export function Icon({ name, size = iconSize.header, color = colors.text, accessibilityLabel, testID }: IconProps) {
  const decorative = accessibilityLabel === undefined;
  return (
    <MaterialCommunityIcons
      name={ICONS[name]}
      size={size}
      color={color}
      testID={testID}
      accessible={!decorative}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={decorative ? undefined : "image"}
      importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}
      accessibilityElementsHidden={decorative}
    />
  );
}
