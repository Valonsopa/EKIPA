import { Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SPORT_PHOTO_OPACITY, SPORT_PHOTO_OVERLAY, sportImageSource } from "../sportImages";

/**
 * The faint sport photograph behind a card, plus its dark overlay. It fills its parent (put it first inside a
 * container that clips with `overflow: hidden`), never takes touches and is hidden from screen readers.
 */
export function SportPhoto({ slug, testID }: { slug: string | null | undefined; testID?: string }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false} importantForAccessibility="no-hide-descendants" testID={testID}>
      <Image accessible={false} source={sportImageSource(slug)} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: SPORT_PHOTO_OPACITY }]} testID={testID ? `${testID}-image` : undefined} />
      <LinearGradient colors={[...SPORT_PHOTO_OVERLAY]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
