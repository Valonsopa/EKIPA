import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ImageSourcePropType,
  type ViewStyle,
} from "react-native";
import type { Activity, OfficialTeam } from "../api";
import type { Locale } from "@ekipa/i18n";
import { getCopy } from "@ekipa/i18n";
import {
  AppCard,
  SportBadge,
  SportIcon,
  getSportTheme,
  useSportTheme,
} from "./sportTheme";

export type NavigationTab = "home" | "explore" | "events" | "teams" | "profile";

const SPORT_IMAGES: Record<string, ImageSourcePropType> = {
  football: require("../../assets/sports/football.jpg"),
  basketball: require("../../assets/sports/basketball.jpg"),
  volleyball: require("../../assets/sports/volleyball.jpg"),
  tennis: require("../../assets/sports/tennis.jpg"),
  "table-tennis": require("../../assets/sports/tennis.jpg"),
  padel: require("../../assets/sports/tennis.jpg"),
  running: require("../../assets/sports/running.jpg"),
  esports: require("../../assets/sports/esports.jpg"),
  "counter-strike-2": require("../../assets/sports/esports.jpg"),
  swimming: require("../../assets/sports/swimming.jpg"),
  cycling: require("../../assets/sports/cycling.jpg"),
};

const TAB_ICONS: Record<NavigationTab, React.ComponentProps<typeof MaterialCommunityIcons>["name"]> = {
  home: "home-variant-outline",
  explore: "compass-outline",
  events: "calendar-month-outline",
  teams: "account-group-outline",
  profile: "account-circle-outline",
};

const TAB_COPY: Record<NavigationTab, "navHome" | "navExplore" | "navEvents" | "navTeams" | "navProfile"> = {
  home: "navHome",
  explore: "navExplore",
  events: "navEvents",
  teams: "navTeams",
  profile: "navProfile",
};

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
  destructive = false,
  loading = false,
  accentOverride,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  destructive?: boolean;
  loading?: boolean;
  accentOverride?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  style?: ViewStyle;
}) {
  const { activeTheme } = useSportTheme();
  const accent = accentOverride ?? activeTheme.accent;
  const blocked = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      style={[
        styles.button,
        destructive
          ? styles.destructiveButton
          : secondary
            ? styles.secondaryButton
            : { backgroundColor: accent, borderColor: accent },
        blocked && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={destructive ? "#FFFFFF" : secondary ? accent : "#080D16"} />
      ) : icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={18}
          color={destructive || secondary ? accent : "#080D16"}
        />
      ) : null}
      <Text
        style={[
          styles.buttonText,
          (secondary || destructive) && { color: accent },
          destructive && styles.destructiveText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ThemedInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor="#9CA3AF"
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function Avatar({
  imageUri,
  name,
  locale,
  size = 44,
}: {
  imageUri?: string | null;
  name: string;
  locale: Locale;
  size?: number;
}) {
  const dimension = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      accessibilityLabel={getCopy(locale).avatarLabel.replace("{name}", name)}
      accessibilityRole="image"
      style={[styles.avatar, dimension]}
    >
      {imageUri ? (
        <Image source={{ uri: imageUri }} resizeMode="cover" style={dimension} />
      ) : (
        <MaterialCommunityIcons name="account-outline" size={size * 0.56} color="#9CA3AF" />
      )}
    </View>
  );
}

export function ActivityCard({
  activity,
  onPress,
  pilotLabel,
  style,
}: {
  activity: Activity;
  onPress?: () => void;
  pilotLabel?: string;
  style?: ViewStyle;
}) {
  const theme = getSportTheme(activity.slug);
  const contents = (
    <>
      <View style={styles.activityPhoto}>
        {SPORT_IMAGES[activity.slug] ? (
          <ImageBackground
            accessibilityElementsHidden
            source={SPORT_IMAGES[activity.slug]}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
            imageStyle={styles.activityImage}
          >
            <View style={styles.photoShade} />
          </ImageBackground>
        ) : null}
        <View style={[styles.activityIcon, { backgroundColor: theme.tint }]}>
          <SportIcon sportId={activity.slug} size={23} color={theme.accent} />
        </View>
        {pilotLabel && activity.pilot ? (
          <Text style={[styles.pilotTag, { color: theme.accent, backgroundColor: theme.tint }]}>
            {pilotLabel}
          </Text>
        ) : null}
      </View>
      <Text style={styles.activityName}>{activity.name}</Text>
      <Text style={styles.activityDescription} numberOfLines={2}>
        {activity.description}
      </Text>
      <View style={styles.formats}>
        {activity.formats.slice(0, 3).map((format) => (
          <Text key={format.code} style={styles.format}>
            {format.name}
          </Text>
        ))}
      </View>
    </>
  );
  const cardStyle = [styles.activityCard, { borderLeftColor: theme.accent }, style];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${activity.name}. ${activity.description}`}
      onPress={onPress}
      style={cardStyle}
    >
      {contents}
    </Pressable>
  ) : (
    <View style={cardStyle}>{contents}</View>
  );
}

export function PlayerCard({
  name,
  username,
  sportId,
  sportLabel,
  subtitle,
  imageUri,
  locale,
  children,
}: {
  name: string;
  locale: Locale;
  username?: string | null;
  sportId?: string | null;
  sportLabel?: string;
  subtitle?: string | null;
  imageUri?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <AppCard style={styles.personCard}>
      <View style={styles.personHeading}>
        <Avatar name={name} imageUri={imageUri} locale={locale} />
        <View style={styles.personInfo}>
          <Text style={styles.personName}>{name}</Text>
          {username ? <Text style={styles.personMeta}>@{username}</Text> : null}
        </View>
        {sportId ? <SportBadge sportId={sportId} label={sportLabel ?? sportId} /> : null}
      </View>
      {subtitle ? <Text style={styles.personSubtitle}>{subtitle}</Text> : null}
      {children}
    </AppCard>
  );
}

export function TeamCard({
  team,
  children,
}: {
  team: Pick<OfficialTeam, "name" | "activitySlug" | "activityName" | "description" | "memberCount" | "status">;
  children?: React.ReactNode;
}) {
  return (
    <AppCard style={styles.teamCard}>
      <View style={styles.teamHeading}>
        <View style={[styles.crest, { backgroundColor: getSportTheme(team.activitySlug).tint }]}>
          <SportIcon sportId={team.activitySlug} size={24} color={getSportTheme(team.activitySlug).accent} />
        </View>
        <View style={styles.personInfo}>
          <Text style={styles.personName}>{team.name}</Text>
          <Text style={styles.personMeta}>
            {team.activityName} · {team.memberCount} · {team.status}
          </Text>
        </View>
      </View>
      {team.description ? <Text style={styles.personSubtitle}>{team.description}</Text> : null}
      {children}
    </AppCard>
  );
}

export function BottomNavigation({
  active,
  locale,
  onSelect,
}: {
  active: NavigationTab;
  locale: Locale;
  onSelect: (tab: NavigationTab) => void;
}) {
  const { activeTheme } = useSportTheme();
  const copy = getCopy(locale);
  const tabs: NavigationTab[] = ["home", "explore", "events", "teams", "profile"];
  return (
    <View accessibilityRole="tablist" style={styles.navigation}>
      {tabs.map((tab) => {
        const selected = active === tab;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onSelect(tab)}
            style={styles.navigationItem}
          >
            <View
              style={[
                styles.navigationIcon,
                selected && { backgroundColor: `${activeTheme.accent}24` },
              ]}
            >
              <MaterialCommunityIcons
                name={TAB_ICONS[tab]}
                size={21}
                color={selected ? activeTheme.accent : "#9CA3AF"}
              />
            </View>
            <Text
              style={[
                styles.navigationLabel,
                selected && { color: activeTheme.accent },
              ]}
            >
              {copy[TAB_COPY[tab]]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  buttonText: { color: "#080D16", fontSize: 14, fontWeight: "800" },
  secondaryButton: { backgroundColor: "#141D29", borderColor: "#344153" },
  destructiveButton: { backgroundColor: "#7F1D1D", borderColor: "#7F1D1D" },
  destructiveText: { color: "#FFFFFF" },
  disabled: { opacity: 0.52 },
  input: {
    minHeight: 48,
    color: "#FFFFFF",
    backgroundColor: "#141D29",
    borderColor: "#344153",
    borderWidth: 1,
    borderRadius: 13,
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#263346",
    borderWidth: 1,
    borderColor: "#3A4B61",
  },
  activityCard: {
    flexBasis: "47%",
    flexGrow: 1,
    minWidth: 145,
    minHeight: 164,
    backgroundColor: "#141D29",
    borderColor: "#283445",
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: 17,
    padding: 14,
    overflow: "hidden",
  },
  activityPhoto: {
    height: 82,
    overflow: "hidden",
    borderRadius: 13,
    backgroundColor: "#202C3A",
    alignItems: "flex-start",
    justifyContent: "flex-end",
  },
  activityImage: { borderRadius: 13 },
  photoShade: { ...StyleSheet.absoluteFill, backgroundColor: "#080D16", opacity: 0.13 },
  activityIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    margin: 8,
  },
  pilotTag: { position: "absolute", top: 8, right: 8, overflow: "hidden", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, fontSize: 9, fontWeight: "900" },
  activityName: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", marginTop: 11 },
  activityDescription: { color: "#9CA3AF", fontSize: 12, lineHeight: 17, marginTop: 5 },
  formats: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 9 },
  format: {
    overflow: "hidden",
    color: "#D1D5DB",
    backgroundColor: "#202C3A",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: "700",
  },
  personCard: { gap: 12 },
  personHeading: { flexDirection: "row", alignItems: "center", gap: 11 },
  personInfo: { flex: 1 },
  personName: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  personMeta: { color: "#9CA3AF", fontSize: 12, marginTop: 3 },
  personSubtitle: { color: "#D1D5DB", fontSize: 13, lineHeight: 19 },
  teamCard: { gap: 11 },
  teamHeading: { flexDirection: "row", alignItems: "center", gap: 12 },
  crest: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  navigation: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    minHeight: 69,
    paddingTop: 7,
    paddingBottom: 9,
    backgroundColor: "#0D1420",
    borderTopColor: "#253244",
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  navigationItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 48 },
  navigationIcon: { width: 34, height: 29, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  navigationLabel: { color: "#9CA3AF", fontSize: 10, fontWeight: "700" },
});
