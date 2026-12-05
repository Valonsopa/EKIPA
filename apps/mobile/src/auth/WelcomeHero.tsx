import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";

/** One wallpaper with every sport in it (football in front). Its top and bottom fade out, so the text and buttons stay readable. */
const WALLPAPER = require("../../assets/brand/welcome-wallpaper.webp") as ImageSourcePropType;

/** Full-screen background of the welcome screen. Decorative: hidden from screen readers. */
export function WelcomeWallpaper() {
  return (
    <View pointerEvents="none" style={styles.fill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="welcome-hero">
      <Image source={WALLPAPER} style={styles.photo} resizeMode="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...(StyleSheet.absoluteFill as object) },
  photo: { width: "100%", height: "100%", opacity: 0.8 },
});
