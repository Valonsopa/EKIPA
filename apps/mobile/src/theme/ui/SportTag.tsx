import { StyleSheet, View } from "react-native";
import { sportIconName, type SportRef } from "../sports";
import { color, control, iconSize, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type SportTagProps = {
  sport: SportRef;
  /** Icon alone (dense lines where the sport is also named elsewhere); the name stays the spoken label. */
  iconOnly?: boolean;
  testID?: string;
};

/** Sport tag (spec 6.9): monochrome icon plus the sport name in ink on `sunken`. Sports have no colours. */
export function SportTag({ sport, iconOnly = false, testID }: SportTagProps) {
  return (
    <View
      style={[styles.tag, iconOnly ? styles.iconOnly : null]}
      accessible
      accessibilityLabel={sport.name}
      testID={testID}
    >
      <Icon name={sportIconName(sport.slug)} size={iconSize.sportTag} color={textColor.text} />
      {iconOnly ? null : (
        <AppText variant="caption" color="text" numberOfLines={1} style={styles.name}>
          {sport.name}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    minHeight: control.sportTagHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    backgroundColor: color.sunken,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
  },
  name: { flexShrink: 1 },
  iconOnly: { paddingHorizontal: space[1] },
});
