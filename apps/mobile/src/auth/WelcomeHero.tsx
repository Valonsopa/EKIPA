import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Icon, color, elevation, radius, sportColor } from "../theme";
import { sportIconName } from "../theme/sports";

type Card = { slug: string; source: ImageSourcePropType; rotate: string; shiftX: number; scale: number; z: number };

/** Sport photos (Unsplash, see docs/specs/mobile-sport-theme-redesign) fanned out like a hand of cards. */
const CARDS: readonly Card[] = [
  { slug: "basketball", source: require("../../assets/sports/basketball.jpg") as ImageSourcePropType, rotate: "-12deg", shiftX: -0.3, scale: 0.78, z: 1 },
  { slug: "tennis", source: require("../../assets/sports/tennis.jpg") as ImageSourcePropType, rotate: "12deg", shiftX: 0.3, scale: 0.78, z: 1 },
  { slug: "football", source: require("../../assets/sports/football.jpg") as ImageSourcePropType, rotate: "0deg", shiftX: 0, scale: 0.92, z: 2 },
];

/** The picture in the middle of the welcome screen. Decorative: hidden from screen readers. */
export function WelcomeHero() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="welcome-hero">
      <View style={styles.stage}>
        {CARDS.map((card) => (
          <View
            key={card.slug}
            style={[
              styles.card,
              { zIndex: card.z, transform: [{ translateX: card.shiftX * 165 }, { rotate: card.rotate }, { scale: card.scale }] },
            ]}
          >
            <Image source={card.source} style={styles.photo} resizeMode="cover" accessible={false} />
            <LinearGradient colors={[`${color.bg}00`, `${color.bg}CC`]} style={styles.shade} />
            <View style={[styles.badge, { backgroundColor: sportColor(card.slug) }]}>
              <Icon name={sportIconName(card.slug)} size={20} color={color.bg} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 120, alignItems: "center", justifyContent: "center" },
  stage: { width: "100%", height: "100%", maxHeight: 380, alignItems: "center", justifyContent: "center" },
  card: {
    position: "absolute",
    height: "100%",
    aspectRatio: 0.8,
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: color.glassBorder,
    backgroundColor: color.surface,
    ...elevation.glow,
  },
  photo: { width: "100%", height: "100%" },
  shade: { ...(StyleSheet.absoluteFill as object) },
  badge: { position: "absolute", left: 10, bottom: 10, width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
