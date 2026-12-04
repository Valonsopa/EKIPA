/**
 * @deprecated Legacy components kept as thin adapters so the not-yet-rebuilt screens compile. New code imports
 * from `src/theme` (Button, TextField, TabBar, PlayerRow, TeamRow, Avatar, ...). The screen rebuild removes
 * this file. The dark card/input look here uses `legacyDark` because those screens still hard-code white text.
 */
import {
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import type { Activity, OfficialTeam } from "../api";
import type { Locale } from "@ekipa/i18n";
import { getCopy } from "@ekipa/i18n";
import { ICONS, type IconName } from "./icons";
import { AppCard, SportBadge, SportIcon } from "./sportTheme";
import { initialsOf } from "./ui/rows";
import { AppText } from "./ui/AppText";
import { Button } from "./ui/Button";
import { TabBar, type TabItem } from "./ui/TabBar";
import { color, legacyDark, radius, space, textColor } from "./tokens";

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

/** Legacy MaterialCommunityIcons glyph names that are not on the allowlist, mapped to the closest concept. */
const LEGACY_GLYPHS: Readonly<Record<string, IconName>> = {
  "calendar-month-outline": "matches",
  "account-group-outline": "people",
  "shield-star-outline": "teams",
  "sword-cross": "teams",
};

function legacyIconName(glyph: string | undefined): IconName | undefined {
  if (!glyph) return undefined;
  const direct = (Object.keys(ICONS) as IconName[]).find((name) => ICONS[name] === glyph);
  return direct ?? LEGACY_GLYPHS[glyph];
}

/** @deprecated Use `Button` with `variant`. `accentOverride` is ignored (one brand accent). */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
  destructive = false,
  loading = false,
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
  /** A legacy MaterialCommunityIcons glyph name; mapped onto the allowlist. */
  icon?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Button
      label={label}
      onPress={onPress}
      variant={destructive ? "destructive" : secondary ? "secondary" : "primary"}
      disabled={disabled}
      loading={loading}
      icon={legacyIconName(icon)}
      style={style}
    />
  );
}

/** @deprecated Use `TextField` (always-visible label, helper, error). */
export function ThemedInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={legacyDark.textMuted}
      selectionColor={color.focus}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

/** @deprecated Use `Avatar` from `src/theme` inside `PlayerRow`. */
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
  const dimension = { width: size, height: size, borderRadius: radius.full };
  return (
    <View
      accessibilityLabel={getCopy(locale).avatarLabel.replace("{name}", name)}
      accessibilityRole="image"
      style={[styles.avatar, dimension]}
    >
      {imageUri ? (
        <Image source={{ uri: imageUri }} resizeMode="cover" style={dimension} />
      ) : (
        <AppText variant="avatarInitials">{initialsOf(name)}</AppText>
      )}
    </View>
  );
}

/** @deprecated Home no longer shows sport cards (spec 12). Sport colour borders are removed. */
export function ActivityCard({
  activity,
  onPress,
  pilotLabel,
  style,
}: {
  activity: Activity;
  onPress?: () => void;
  pilotLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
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
          />
        ) : null}
        <View style={styles.activityIcon}>
          <SportIcon sportId={activity.slug} size={20} color={textColor.text} />
        </View>
        {pilotLabel && activity.pilot ? <Text style={styles.pilotTag}>{pilotLabel}</Text> : null}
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
  const cardStyle = [styles.activityCard, style];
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

/** @deprecated Use `PlayerRow`. */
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

/** @deprecated Use `TeamRow` (roles and statuses as words, never enums). */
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
        <View style={styles.crest}>
          <SportIcon sportId={team.activitySlug} size={24} color={textColor.text} />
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

const LEGACY_TABS: ReadonlyArray<{
  key: NavigationTab;
  copyKey: "navHome" | "navExplore" | "navEvents" | "navTeams" | "navProfile";
  icon: IconName;
  iconSelected: IconName;
}> = [
  { key: "home", copyKey: "navHome", icon: "home", iconSelected: "homeSelected" },
  { key: "events", copyKey: "navEvents", icon: "matches", iconSelected: "matchesSelected" },
  { key: "teams", copyKey: "navTeams", icon: "teams", iconSelected: "teamsSelected" },
  { key: "explore", copyKey: "navExplore", icon: "search", iconSelected: "search" },
  { key: "profile", copyKey: "navProfile", icon: "profile", iconSelected: "profileSelected" },
];

/**
 * @deprecated Use `TabBar` with `mainTabs(locale)` (spec 6.11 names: Home, Matches, Teams, Search, Profile).
 * This adapter keeps the legacy tab keys and labels for the current App routes, in the spec's order.
 */
export function BottomNavigation({
  active,
  locale,
  onSelect,
}: {
  active: NavigationTab;
  locale: Locale;
  onSelect: (tab: NavigationTab) => void;
}) {
  const copy = getCopy(locale);
  const tabs: TabItem<NavigationTab>[] = LEGACY_TABS.map((tab) => ({
    key: tab.key,
    label: copy[tab.copyKey],
    icon: tab.icon,
    iconSelected: tab.iconSelected,
  }));
  return <TabBar tabs={tabs} activeKey={active} onSelect={onSelect} />;
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    color: legacyDark.text,
    backgroundColor: legacyDark.surface,
    borderColor: legacyDark.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    fontSize: 16,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: color.sunken,
  },
  activityCard: {
    flexBasis: "47%",
    flexGrow: 1,
    minWidth: 145,
    minHeight: 164,
    backgroundColor: legacyDark.surface,
    borderColor: legacyDark.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space[3],
    overflow: "hidden",
  },
  activityPhoto: {
    height: 82,
    overflow: "hidden",
    borderRadius: radius.sm,
    backgroundColor: legacyDark.raised,
    alignItems: "flex-start",
    justifyContent: "flex-end",
  },
  activityImage: { borderRadius: radius.sm },
  activityIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: color.sunken,
    margin: space[2],
  },
  pilotTag: {
    position: "absolute",
    top: space[2],
    right: space[2],
    overflow: "hidden",
    borderRadius: radius.sm,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    fontSize: 12,
    color: color.text,
    backgroundColor: color.sunken,
  },
  activityName: { color: legacyDark.text, fontSize: 16, fontWeight: "700", marginTop: space[3] },
  activityDescription: { color: legacyDark.textMuted, fontSize: 13, lineHeight: 18, marginTop: space[1] },
  formats: { flexDirection: "row", flexWrap: "wrap", gap: space[1], marginTop: space[2] },
  format: {
    overflow: "hidden",
    color: legacyDark.textSoft,
    backgroundColor: legacyDark.raised,
    borderRadius: radius.sm,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    fontSize: 12,
  },
  personCard: { gap: space[3] },
  personHeading: { flexDirection: "row", alignItems: "center", gap: space[3] },
  personInfo: { flex: 1 },
  personName: { color: legacyDark.text, fontSize: 16, fontWeight: "700" },
  personMeta: { color: legacyDark.textMuted, fontSize: 13, marginTop: space[1] },
  personSubtitle: { color: legacyDark.textSoft, fontSize: 13, lineHeight: 18 },
  teamCard: { gap: space[3] },
  teamHeading: { flexDirection: "row", alignItems: "center", gap: space[3] },
  crest: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: color.sunken,
  },
});
