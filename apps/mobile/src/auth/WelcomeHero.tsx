import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";

/** One picture with every sport in it. Its edges are already faded to transparent, so it melts into the backdrop. */
const SPORTS = require("../../assets/brand/welcome-sports.webp") as ImageSourcePropType;

/** The picture in the middle of the welcome screen. Decorative: hidden from screen readers. */
export function WelcomeHero() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="welcome-hero">
      <Image source={SPORTS} style={styles.photo} resizeMode="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 120, alignItems: "center", justifyContent: "center" },
  photo: { width: "100%", height: "100%", opacity: 0.75 },
});
